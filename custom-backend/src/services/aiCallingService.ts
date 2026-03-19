import twilio from 'twilio';
import { openAIService } from './openAIService.js';
import { crmDataService } from './crmDataService.js';
import { AI_PROMPTS } from '../config/ai/prompts.js';
import axios from 'axios';
import { openaiAudioService } from './openai.audio.service.js';

const VoiceResponse = twilio.twiml.VoiceResponse;

// Initialize Twilio client
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

if (!accountSid || !authToken || !twilioPhoneNumber) {
  console.warn('⚠️ Twilio credentials not found. AI calling will not work.');
}

// const client = accountSid && authToken ? twilio(accountSid, authToken) : null;

// In-memory call context. Twilio webhooks MUST hit this same server (see BASE_URL / AI_CALLING_BASE_URL).
const callContexts = new Map<string, {
  leadId?: string;
  agentId: string;
  organizationToken: string;
  leadData?: unknown;
  startTime: Date;
}>();

interface InitiateCallParams {
  organizationToken: string;
  leadId?: string;
  phoneNumber: string;
  agentId: string;
  leadName?: string;
  leadData?: unknown;
}

export const aiCallingService = {
  /**
   * Initiate an AI-powered outbound call
   */

initiateCall: async (params: InitiateCallParams): Promise<{
  success: boolean;
  callSid: string;
  message: string;
  error?: string;
}> => {
  try {
    let targetNumber = params.phoneNumber;

    // Format number
    if (!targetNumber.startsWith("+")) {
      targetNumber = `+91${targetNumber}`;
    }

    const baseUrl = process.env.AI_CALLING_BASE_URL

    if (!baseUrl) {
      throw new Error("BASE_URL is required");
    }

    const cleanBaseUrl = baseUrl.replace(/\/$/, "");

    // Vobiz API call
    const response = await axios.post(
      process.env.VOBIZ_CALL_URL as string,
      {
        from: process.env.VOBIZ_CALLER_ID,
        to: targetNumber,
        answer_url: `${cleanBaseUrl}/api/ai-calling/webhook/outbound`,
        hangup_url: `${cleanBaseUrl}/api/ai-calling/webhook/status`,
        method: "POST",
      },
      {
        headers: {
          "X-Auth-ID": process.env.VOBIZ_AUTH_ID!,
          "X-Auth-Token": process.env.VOBIZ_AUTH_TOKEN!,
          "Content-Type": "application/json",
        },
      }
    );

    const callSid =
      response.data?.uuid ||
      response.data?.request_uuid ||
      "unknown";
      

    // Store context
    callContexts.set(callSid, {
      ...(params.leadId ? { leadId: params.leadId } : {}),
      agentId: params.agentId,
      organizationToken: params.organizationToken,
      ...(params.leadData != null ? { leadData: params.leadData } : {}),
      startTime: new Date(),
    });

    console.log("📞 Call Initiated:", callSid);

    return {
      success: true,
      callSid,
      message: "Call initiated via Vobiz successfully",
    };

  } catch (error) {
    console.error("❌ Vobiz Call Error:", error);

    return {
      success: false,
      callSid: "",
      message: "Failed to initiate call via Vobiz",
      error: error instanceof Error ? error.message : "Something went wrong",
    };
  }
},

  /**
   * Handle when outbound call is answered
   */

  handleOutboundCall: async (body: { CallSid?: string; [key: string]: unknown }): Promise<string> => {
  const callSid = body.CallSid || "";

  console.log("handle", callSid);

  const baseUrl =
      process.env.BASE_URL ||
      process.env.AI_CALLING_BASE_URL ||
      process.env.VITE_APP_URL;

    if (!baseUrl) {
      throw new Error("BASE_URL is required");
    }

  const cleanBaseUrl = baseUrl.replace(/\/$/, "");

  const context = callSid ? callContexts.get(callSid) : undefined;

  console.log("📞 Vobiz Call Answered:", callSid);

  let greeting = AI_PROMPTS.greeting;

  // CRM attach
  if (context?.leadId) {
    try {
      const crmData = await crmDataService.getLeadData(context.leadId);
      context.leadData = crmData;

      if (crmData?.name) {
        greeting = `Hello ${crmData.name}, this is Shalini from MaxPine Group. How can I help you today?`;
      }
    } catch (err) {
      console.error("CRM Error:", err);
    }
  }

  // 🔥 TEXT → AUDIO
  const audioUrl = await openaiAudioService.generateAudio(greeting, callSid);

  return `
<Response>
  <Play>${audioUrl}</Play>
  <GetInput type="speech" action="${cleanBaseUrl}/api/ai-calling/webhook" />
</Response>
`;
},

  /**
   * Handle speech gathering and AI response
   */
  handleGather: async (
  body: Record<string, unknown>
): Promise<string> => {

  const callSid = String(body.CallSid ?? "");

  // 🔥 Safe speech extraction
  let speechResult = "";

  if (typeof body.SpeechResult === "string") {
    speechResult = body.SpeechResult;
  } else if (typeof body.speech === "string") {
    speechResult = body.speech;
  } else if (typeof body.input === "string") {
    speechResult = body.input;
  }

  speechResult = speechResult.trim();

  const context = callSid ? callContexts.get(callSid) : undefined;

  console.log("🗣 User:", speechResult);

  // ❌ No speech OR no context
  if (!speechResult || !context) {
    const retryAudio = await openaiAudioService.generateAudio(
      AI_PROMPTS.noSpeech,
      callSid
    );

    return `
<Response>
  <Play>${retryAudio}</Play>
  <GetInput type="speech" action="/api/vobiz/webhook" />
</Response>
`;
  }

  try {
    // 🔥 CRM Data
    const crmData = context.leadId
      ? await crmDataService.getLeadData(context.leadId)
      : null;

    const projectsData = await crmDataService.getProjectsData(
      context.organizationToken ?? ""
    );

    // 🤖 AI Response
    const aiResponse = await openAIService.generateResponse(
      speechResult,
      callSid,
      {
        leadId: context.leadId,
        leadData: context.leadData ?? crmData,
        projectsData,
        organizationToken: context.organizationToken ?? "",
      }
    );

    // 🔊 TEXT → AUDIO
    const audioUrl = await openaiAudioService.generateAudio(
      aiResponse.text,
      callSid
    );

    return `
<Response>
  <Play>${audioUrl}</Play>
  <GetInput type="speech" action="/api/vobiz/webhook" />
</Response>
`;

  } catch (error) {
    console.error("❌ AI Error:", error);

    const errorAudio = await openaiAudioService.generateAudio(
      AI_PROMPTS.error,
      callSid
    );

    return `
<Response>
  <Play>${errorAudio}</Play>
  <Hangup />
</Response>
`;
  }
},

  /**
   * Handle call status updates
   */
  handleCallStatus: async (body: Record<string, unknown>): Promise<void> => {
    const callStatus = String(body.CallStatus || '');
    const callSid = String(body.CallSid || '');

    if (callStatus === 'completed' || callStatus === 'failed' || callStatus === 'busy' || callStatus === 'no-answer') {
      const context = callContexts.get(callSid);

      if (context) {
        try {
          await openAIService.finalizeConversation(callSid, context);
        } catch (error) {
          console.error('Error finalizing conversation:', error);
        }

        callContexts.delete(callSid);
        openAIService.clearConversationContext(callSid);
      }
    }
  },

  getCallStatus: async (callSid: string): Promise<Record<string, unknown> | null> => {
    const context = callContexts.get(callSid);
    if (!context) return null;
    return {
      callSid,
      status: 'active',
      context
    };
  },

  getErrorTwiml: (): string => {
    const twiml = new VoiceResponse();
    twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.error);
    twiml.hangup();
    return twiml.toString();
  }
};

import twilio from 'twilio';
import { openAIService } from './openAIService.js';
import { crmDataService } from './crmDataService.js';
import { AI_PROMPTS } from '../config/ai/prompts.js';

const VoiceResponse = twilio.twiml.VoiceResponse;

// Initialize Twilio client
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

if (!accountSid || !authToken || !twilioPhoneNumber) {
  console.warn('⚠️ Twilio credentials not found. AI calling will not work.');
}

const client = accountSid && authToken ? twilio(accountSid, authToken) : null;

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
    if (!client) {
      return {
        success: false,
        callSid: '',
        message: 'Twilio not configured'
      };
    }

    try {
      // Format phone number
      let targetNumber = params.phoneNumber;
      if (!targetNumber.startsWith('+')) {
        targetNumber = `+91${targetNumber}`; // Assuming Indian number
      }

      // Get base URL for webhooks - Twilio will POST outbound/gather/status to this host
      let baseUrl = process.env.BASE_URL || process.env.AI_CALLING_BASE_URL || process.env.VITE_APP_URL;
      if (!baseUrl) {
        throw new Error('BASE_URL, AI_CALLING_BASE_URL, or VITE_APP_URL must be set in environment variables');
      }

      baseUrl = baseUrl.replace(/\/$/, '');

      if (!twilioPhoneNumber) {
        throw new Error('Twilio phone number not configured');
      }

      // Create call
      const call = await client.calls.create({
        to: targetNumber,
        from: twilioPhoneNumber,
        url: `${baseUrl}/api/ai-calling/webhook/outbound`,
        method: 'POST',
        statusCallback: `${baseUrl}/api/ai-calling/webhook/status`,
        statusCallbackMethod: 'POST',
      });

      callContexts.set(call.sid, {
        ...(params.leadId ? { leadId: params.leadId } : {}),
        agentId: params.agentId,
        organizationToken: params.organizationToken,
        ...(params.leadData != null ? { leadData: params.leadData } : {}),
        startTime: new Date()
      });
      console.log('📞 [AI Call] Initiate: context stored for CallSid=', call.sid.substring(0, 12) + '...', '| webhooks will be sent to', baseUrl);

      return {
        success: true,
        callSid: call.sid,
        message: 'AI call initiated successfully'
      };
    } catch (error: unknown) {
      console.error('Error initiating AI call:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to initiate call';
      return {
        success: false,
        callSid: '',
        message: errorMessage
      };
    }
  },

  /**
   * Handle when outbound call is answered
   */
  handleOutboundCall: async (body: { CallSid?: string; [key: string]: unknown }): Promise<string> => {
    const twiml = new VoiceResponse();
    const callSid = (body.CallSid as string) || '';

    const context = callSid ? callContexts.get(callSid) : undefined;
    console.log('📞 [AI Call] Outbound answered: CallSid=', callSid.substring(0, 12) + '...', '| hasContext=', !!context, '| contextMapSize=', callContexts.size);

    if (context) {
      if (context.leadId) {
        try {
          const crmData = await crmDataService.getLeadData(context.leadId);
          context.leadData = typeof context.leadData === 'object' && context.leadData !== null
            ? { ...context.leadData as object, ...crmData as object }
            : crmData;
        } catch (error) {
          console.error('Error loading CRM data:', error);
        }
      }
    }

    twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.greeting);

    const gather = twiml.gather({
      input: ['speech'],
      action: '/api/ai-calling/webhook/gather',
      method: 'POST',
      speechTimeout: 'auto',
      language: 'hi-IN',
      hints: 'hello, namaste, property, apartment, villa, budget, location, requirement'
    });

    gather.say({ voice: 'alice', language: 'en-IN' }, 'Please tell me about your property requirements.');

    twiml.redirect('/api/ai-calling/webhook/gather');

    return twiml.toString();
  },

  /**
   * Handle speech gathering and AI response
   */
  handleGather: async (body: { SpeechResult?: string; UnstableSpeechResult?: string; CallSid?: string; [key: string]: unknown }): Promise<string> => {
    const twiml = new VoiceResponse();
    // Twilio sends SpeechResult when final; sometimes UnstableSpeechResult has interim/result
    let speechResult = String(body.SpeechResult ?? '').trim();
    if (!speechResult && body.UnstableSpeechResult != null) {
      speechResult = String(body.UnstableSpeechResult).trim();
    }
    const callSid = String(body.CallSid ?? '');

    const context = callSid ? callContexts.get(callSid) : undefined;

    // Debug: exact cause of "I didn't catch that"
    const bodyKeys = body ? Object.keys(body).sort().join(', ') : 'none';
    const reason = !context ? 'no_context' : !speechResult ? 'no_speech' : 'ok';
    const speechLen = speechResult.length;
    const usedUnstable = !body.SpeechResult && !!body.UnstableSpeechResult;
    console.log('📞 [AI Gather] CAUSE:', reason, '| speechResultLength=', speechLen, '| usedUnstableSpeechResult=', usedUnstable, '| hasContext=', !!context, '| bodyKeys=', bodyKeys);
    if (reason === 'no_context') {
      console.log('📞 [AI Gather] FIX: Set AI_CALLING_BASE_URL (or BASE_URL) so Twilio webhooks hit THIS same server. For local dev use ngrok and set that URL.');
    }
    if (reason === 'no_speech') {
      console.log('📞 [AI Gather] FIX: Twilio sent no speech text. Check: (1) Caller spoke after beep (2) speechTimeout/language (3) body keys above – ensure SpeechResult or UnstableSpeechResult present.');
    }

    if (speechResult && context) {
      try {
        const crmData = context.leadId
          ? await crmDataService.getLeadData(context.leadId)
          : null;
        const projectsData = await crmDataService.getProjectsData(context.organizationToken || '');

        const aiResponse = await openAIService.generateResponse(
          speechResult,
          callSid,
          {
            leadId: context.leadId,
            leadData: context.leadData || crmData,
            projectsData,
            organizationToken: context.organizationToken || ''
          }
        );

        twiml.say({ voice: 'alice', language: 'en-IN' }, aiResponse.text);

        const gather = twiml.gather({
          input: ['speech'],
          action: '/api/ai-calling/webhook/gather',
          method: 'POST',
          speechTimeout: 'auto',
          language: 'hi-IN'
        });

        gather.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.followUp);

        twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.goodbye);
        twiml.hangup();
      } catch (error) {
        console.error('Error generating AI response:', error);
        twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.error);
        twiml.redirect('/api/ai-calling/webhook/gather');
      }
    } else {
      twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.noSpeech);
      twiml.gather({
        input: ['speech'],
        action: '/api/ai-calling/webhook/gather',
        method: 'POST',
        speechTimeout: 'auto',
        language: 'hi-IN'
      });
    }

    return twiml.toString();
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

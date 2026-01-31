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

// Store call context (leadId, agentId, etc.)
const callContexts = new Map<string, {
  leadId?: string | undefined;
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

      // Get base URL for webhooks
      let baseUrl = process.env.BASE_URL || process.env.AI_CALLING_BASE_URL || process.env.VITE_APP_URL;
      if (!baseUrl) {
        throw new Error('BASE_URL, AI_CALLING_BASE_URL, or VITE_APP_URL must be set in environment variables');
      }

      // Remove trailing slash if present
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

      // Store call context
      callContexts.set(call.sid, {
        leadId: params.leadId || undefined,
        agentId: params.agentId,
        organizationToken: params.organizationToken,
        leadData: params.leadData,
        startTime: new Date()
      });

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

    // Get call context
    const context = callSid ? callContexts.get(callSid) : undefined;
    if (context) {
      // Load CRM data for this lead if available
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

    // Initial greeting
    twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.greeting);

    // Gather user input
    const gather = twiml.gather({
      input: ['speech'],
      action: '/api/ai-calling/webhook/gather',
      method: 'POST',
      speechTimeout: 'auto',
      language: 'hi-IN', // Hindi-India for better recognition
      hints: 'hello, namaste, property, apartment, villa, budget, location, requirement'
    });

    gather.say({ voice: 'alice', language: 'en-IN' }, 'Please tell me about your property requirements.');

    // If no input, redirect
    twiml.redirect('/api/ai-calling/webhook/gather');

    return twiml.toString();
  },

  /**
   * Handle speech gathering and AI response
   */
  handleGather: async (body: { SpeechResult?: string; CallSid?: string; [key: string]: unknown }): Promise<string> => {
    const twiml = new VoiceResponse();
    const speechResult = String(body.SpeechResult || '');
    const callSid = String(body.CallSid || '');

    const context = callSid ? callContexts.get(callSid) : undefined;

    if (speechResult && context) {
      try {
        // Get CRM data for context
        const crmData = context.leadId
          ? await crmDataService.getLeadData(context.leadId)
          : null;

        // Get projects data if needed
        const projectsData = await crmDataService.getProjectsData(context.organizationToken || '');

        // Generate AI response with function calling
        const aiResponse = await openAIService.generateResponse(
          speechResult,
          callSid,
          {
            leadId: context.leadId || undefined,
            leadData: context.leadData || crmData,
            projectsData,
            organizationToken: context.organizationToken || ''
          }
        );

        // Say the AI response
        twiml.say({ voice: 'alice', language: 'en-IN' }, aiResponse.text);

        // Continue conversation
        const gather = twiml.gather({
          input: ['speech'],
          action: '/api/ai-calling/webhook/gather',
          method: 'POST',
          speechTimeout: 'auto',
          language: 'hi-IN'
        });

        gather.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.followUp);

        // If no input, say goodbye
        twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.goodbye);
        twiml.hangup();
      } catch (error) {
        console.error('Error generating AI response:', error);
        twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.error);
        twiml.redirect('/api/ai-calling/webhook/gather');
      }
    } else {
      // No speech detected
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

    console.log('AI Call status:', callStatus, 'CallSid:', callSid);

    // Clean up conversation context when call ends
    if (callStatus === 'completed' || callStatus === 'failed' || callStatus === 'busy' || callStatus === 'no-answer') {
      const context = callContexts.get(callSid);

      if (context) {
        // Finalize conversation summary and update CRM
        try {
          await openAIService.finalizeConversation(callSid, context);
        } catch (error) {
          console.error('Error finalizing conversation:', error);
        }

        // Clean up context
        callContexts.delete(callSid);
        openAIService.clearConversationContext(callSid);
      }
    }
  },

  /**
   * Get call status
   */
  getCallStatus: async (callSid: string): Promise<Record<string, unknown> | null> => {
    const context = callContexts.get(callSid);
    if (!context) {
      return null;
    }

    // You can enhance this to get real-time status from Twilio
    return {
      callSid,
      status: 'active', // This would come from Twilio API
      context
    };
  },

  /**
   * Get error TwiML
   */
  getErrorTwiml: (): string => {
    const twiml = new VoiceResponse();
    twiml.say({ voice: 'alice', language: 'en-IN' }, AI_PROMPTS.error);
    twiml.hangup();
    return twiml.toString();
  }
};

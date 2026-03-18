/**
 * OpenAI Realtime API Service
 *
 * Provides speech-to-speech AI conversation via the OpenAI Realtime
 * WebSocket API.  Supports CRM function calling (update_lead_description,
 * get_project_information) and conversation transcript tracking for
 * post-call summary.
 */

import WebSocket from 'ws';
import dotenv from 'dotenv';
import { AI_PROMPTS } from '../config/ai/prompts.js';
import { crmDataService } from './crmDataService.js';

dotenv.config();

const OPENAI_API_KEY = process.env.OPEN_AI_API_KEY || '';
const OPENAI_REALTIME_URL = 'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview';

if (!OPENAI_API_KEY) {
  console.warn('[OpenAI] OPEN_AI_API_KEY not found. AI calling will not work.');
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RealtimeSession {
  ws: WebSocket;
  callId: string;
  leadId: string | undefined;
  organizationToken: string;
  transcript: Array<{ role: 'user' | 'assistant'; text: string }>;
  ready: boolean;
}

interface SessionContext {
  leadId: string | undefined;
  leadData: unknown;
  projectsData: unknown[] | undefined;
  organizationToken: string;
}

type AudioDeltaCallback = (base64Audio: string) => void;
type SessionReadyCallback = () => void;

// ---------------------------------------------------------------------------
// CRM Tool definitions for Realtime API
// ---------------------------------------------------------------------------

const CRM_TOOLS = [
  {
    type: 'function' as const,
    name: 'update_lead_description',
    description: 'Update the lead description with summarized conversation details and requirements',
    parameters: {
      type: 'object',
      properties: {
        leadId: {
          type: 'string',
          description: 'The ID of the lead to update',
        },
        summary: {
          type: 'string',
          description: 'A concise summary of the conversation, including requirements, budget, preferences, and any important details',
        },
        requirements: {
          type: 'object',
          description: 'Structured requirements extracted from the conversation',
          properties: {
            propertyType: { type: 'string', description: 'Type of property interested in' },
            budget: { type: 'string', description: 'Budget range mentioned' },
            location: { type: 'string', description: 'Preferred location' },
            bedrooms: { type: 'string', description: 'Number of bedrooms' },
            otherRequirements: { type: 'string', description: 'Any other requirements mentioned' },
          },
        },
      },
      required: ['leadId', 'summary'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_project_information',
    description: 'Get detailed information about a specific project or property',
    parameters: {
      type: 'object',
      properties: {
        projectName: {
          type: 'string',
          description: 'Name of the project to get information about',
        },
      },
      required: ['projectName'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_available_properties',
    description: 'Search for available properties matching lead requirements (budget, location, property type)',
    parameters: {
      type: 'object',
      properties: {
        minBudget: { type: 'number', description: 'Minimum budget in INR' },
        maxBudget: { type: 'number', description: 'Maximum budget in INR' },
        location: { type: 'string', description: 'Preferred location or city' },
        propertyType: { type: 'string', description: 'Type: apartment, villa, commercial, plot' },
        bedrooms: { type: 'string', description: 'Number of bedrooms (e.g., "2BHK", "3BHK")' },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'schedule_site_visit',
    description: 'Schedule a site visit for the lead at a specific project',
    parameters: {
      type: 'object',
      properties: {
        leadId: { type: 'string', description: 'Lead ID' },
        projectName: { type: 'string', description: 'Project name for site visit' },
        preferredDate: { type: 'string', description: 'Preferred date (YYYY-MM-DD)' },
        preferredTime: { type: 'string', description: 'Preferred time slot (morning/afternoon/evening)' },
      },
      required: ['leadId', 'projectName', 'preferredDate'],
    },
  },
  {
    type: 'function' as const,
    name: 'check_unit_availability',
    description: 'Check real-time availability of units in a specific project',
    parameters: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'Project ID' },
        unitType: { type: 'string', description: 'Unit type (e.g., 2BHK, 3BHK)' },
      },
      required: ['projectId'],
    },
  },
];

// ---------------------------------------------------------------------------
// Active sessions
// ---------------------------------------------------------------------------

const activeSessions = new Map<string, RealtimeSession>();

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const openAIRealtimeService = {
  /**
   * Open a Realtime WebSocket session for a call.
   * Returns callbacks to feed audio in and receive audio out.
   */
  createSession(
    callId: string,
    context: SessionContext,
    onAudioDelta: AudioDeltaCallback,
    onSessionReady: SessionReadyCallback
  ): {
    sendAudio: (base64Pcm16: string) => void;
    sendText: (text: string) => void;
    close: () => void;
  } {
    if (!OPENAI_API_KEY) {
      throw new Error('OpenAI API key not configured');
    }

    const ws = new WebSocket(OPENAI_REALTIME_URL, {
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        'OpenAI-Beta': 'realtime=v1',
      },
    });

    const session: RealtimeSession = {
      ws,
      callId,
      leadId: context.leadId,
      organizationToken: context.organizationToken,
      transcript: [],
      ready: false,
    };

    activeSessions.set(callId, session);

    ws.on('open', () => {
      console.log(`[OpenAI] Realtime WebSocket connected for call ${callId.substring(0, 16)}...`);

      let systemInstructions = AI_PROMPTS.system;
      if (context.leadData && typeof context.leadData === 'object') {
        const lead = context.leadData as Record<string, unknown>;
        systemInstructions += `\n\nLead Information:\n- Name: ${lead.full_name || lead.name || 'Not provided'}\n- Phone: ${lead.phone || 'Not provided'}\n- Email: ${lead.email || 'Not provided'}\n- Current Status: ${lead.status || 'Not provided'}\n- Previous Description: ${lead.description || 'None'}`;
      }
      if (context.projectsData && context.projectsData.length > 0) {
        systemInstructions += `\n\nAvailable Projects:\n${context.projectsData.map((p: unknown) => {
          const project = p as Record<string, unknown>;
          return `- ${project.name || project.project_name || 'Unknown'}: ${project.description || 'No description'}`;
        }).join('\n')}`;
      }

      const sessionConfig = {
        type: 'session.update',
        session: {
          modalities: ['text', 'audio'],
          voice: 'alloy',
          instructions: systemInstructions,
          input_audio_format: 'pcm16',
          output_audio_format: 'pcm16',
          input_audio_transcription: { model: 'whisper-1' },
          turn_detection: {
            type: 'server_vad',
            threshold: 0.5,
            prefix_padding_ms: 300,
            silence_duration_ms: 500,
          },
          tools: CRM_TOOLS,
          tool_choice: 'auto',
        },
      };

      ws.send(JSON.stringify(sessionConfig));
    });

    ws.on('message', async (data: WebSocket.Data) => {
      try {
        const event = JSON.parse(data.toString());
        await handleRealtimeEvent(event, session, context, onAudioDelta, onSessionReady);
      } catch (err) {
        console.error('[OpenAI] Error handling Realtime event:', err);
      }
    });

    ws.on('error', (err) => {
      console.error(`[OpenAI] Realtime WebSocket error for call ${callId.substring(0, 16)}:`, err.message);
    });

    ws.on('close', (code, reason) => {
      console.log(`[OpenAI] Realtime WebSocket closed for call ${callId.substring(0, 16)}: code=${code} reason=${reason.toString()}`);
      activeSessions.delete(callId);
    });

    return {
      sendAudio: (base64Pcm16: string) => {
        if (ws.readyState === WebSocket.OPEN && session.ready) {
          ws.send(JSON.stringify({
            type: 'input_audio_buffer.append',
            audio: base64Pcm16,
          }));
        }
      },
      sendText: (text: string) => {
        if (ws.readyState !== WebSocket.OPEN || !session.ready) return;
        const cleaned = text.trim();
        if (!cleaned) return;

        ws.send(JSON.stringify({
          type: 'conversation.item.create',
          item: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text: cleaned }],
          },
        }));
        ws.send(JSON.stringify({ type: 'response.create' }));
      },
      close: () => {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
        activeSessions.delete(callId);
      },
    };
  },

  /**
   * Finalize conversation -- generate summary and update lead.
   * Called after the call ends.
   */
  async finalizeConversation(callId: string, context: Record<string, unknown>): Promise<void> {
    const session = activeSessions.get(callId);
    const transcript = session?.transcript;

    if (!transcript || transcript.length === 0 || !context.leadId) {
      activeSessions.delete(callId);
      return;
    }

    try {
      const conversationText = transcript
        .map((msg) => `${msg.role === 'user' ? 'Lead' : 'Shalini'}: ${msg.text}`)
        .join('\n');

      if (!OPENAI_API_KEY) return;

      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

      const summaryCompletion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'Summarize this phone conversation between Shalini (AI agent) and a lead. Include key requirements, budget, preferences, and any important details. Keep it concise.',
          },
          { role: 'user', content: conversationText },
        ],
        max_tokens: 300,
        temperature: 0.7,
      });

      const summary = summaryCompletion.choices[0]?.message?.content || '';
      if (summary) {
        await crmDataService.updateLeadDescription(context.leadId as string, summary, undefined);
        console.log(`[OpenAI] Conversation finalized for call ${callId.substring(0, 16)}`);
      }
    } catch (error) {
      console.error('[OpenAI] Error finalizing conversation:', error);
    } finally {
      activeSessions.delete(callId);
    }
  },

  /**
   * Clear session for a call
   */
  clearSession(callId: string): void {
    const session = activeSessions.get(callId);
    if (session) {
      if (session.ws.readyState === WebSocket.OPEN) {
        session.ws.close();
      }
      activeSessions.delete(callId);
    }
  },

  /**
   * Get transcript for a call
   */
  getTranscript(callId: string): Array<{ role: 'user' | 'assistant'; text: string }> {
    return activeSessions.get(callId)?.transcript || [];
  },
};

// ---------------------------------------------------------------------------
// Realtime event handler
// ---------------------------------------------------------------------------

async function handleRealtimeEvent(
  event: Record<string, unknown>,
  session: RealtimeSession,
  context: SessionContext,
  onAudioDelta: AudioDeltaCallback,
  onSessionReady: SessionReadyCallback
): Promise<void> {
  const eventType = event.type as string;

  switch (eventType) {
    case 'session.created':
      console.log(`[OpenAI] Session created for call ${session.callId.substring(0, 16)}`);
      break;

    case 'session.updated':
      session.ready = true;
      console.log(`[OpenAI] Session configured for call ${session.callId.substring(0, 16)}`);
      onSessionReady();
      break;

    case 'response.audio.delta': {
      const audioDelta = event.delta as string | undefined;
      if (audioDelta) {
        onAudioDelta(audioDelta);
      }
      break;
    }

    case 'response.audio_transcript.done': {
      const assistantText = event.transcript as string | undefined;
      if (assistantText) {
        session.transcript.push({ role: 'assistant', text: assistantText });
      }
      break;
    }

    case 'conversation.item.input_audio_transcription.completed': {
      const userText = event.transcript as string | undefined;
      if (userText) {
        session.transcript.push({ role: 'user', text: userText });
        console.log(`[OpenAI] User said: "${userText.substring(0, 80)}..."`);
      }
      break;
    }

    case 'response.function_call_arguments.done': {
      await handleFunctionCall(event, session, context);
      break;
    }

    case 'error': {
      const errorData = event.error as Record<string, unknown> | undefined;
      console.error('[OpenAI] Realtime API error:', errorData?.message || event);
      break;
    }

    case 'input_audio_buffer.speech_started':
    case 'input_audio_buffer.speech_stopped':
    case 'input_audio_buffer.committed':
    case 'response.created':
    case 'response.done':
    case 'response.output_item.added':
    case 'response.output_item.done':
    case 'response.content_part.added':
    case 'response.content_part.done':
    case 'response.audio.done':
    case 'conversation.item.created':
      break;

    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Function call handler
// ---------------------------------------------------------------------------

async function handleFunctionCall(
  event: Record<string, unknown>,
  session: RealtimeSession,
  context: SessionContext
): Promise<void> {
  const fnName = event.name as string;
  const argsStr = event.arguments as string;
  const callItemId = event.call_id as string;

  let args: Record<string, unknown>;
  try {
    args = JSON.parse(argsStr);
  } catch {
    console.error('[OpenAI] Failed to parse function call arguments:', argsStr);
    return;
  }

  console.log(`[OpenAI] Function call: ${fnName}(${JSON.stringify(args).substring(0, 100)}...)`);

  let resultContent: string;

  if (fnName === 'update_lead_description' && context.leadId) {
    try {
      await crmDataService.updateLeadDescription(
        context.leadId,
        args.summary as string,
        args.requirements as Record<string, unknown> | undefined
      );
      resultContent = JSON.stringify({ success: true, message: 'Lead description updated successfully' });
    } catch (error) {
      console.error('[OpenAI] Error updating lead description:', error);
      resultContent = JSON.stringify({ success: false, message: 'Failed to update lead description' });
    }
  } else if (fnName === 'get_project_information') {
    try {
      const projectInfo = await crmDataService.getProjectInfo(
        args.projectName as string,
        context.organizationToken
      );
      resultContent = JSON.stringify(projectInfo || { error: 'Project not found' });
    } catch (error) {
      console.error('[OpenAI] Error getting project information:', error);
      resultContent = JSON.stringify({ error: 'Failed to get project information' });
    }
  } else {
    resultContent = JSON.stringify({ error: `Unknown function: ${fnName}` });
  }

  if (session.ws.readyState === WebSocket.OPEN) {
    session.ws.send(JSON.stringify({
      type: 'conversation.item.create',
      item: {
        type: 'function_call_output',
        call_id: callItemId,
        output: resultContent,
      },
    }));

    session.ws.send(JSON.stringify({ type: 'response.create' }));
  }
}

// Keep backward-compatible export name
export const openAIService = {
  finalizeConversation: openAIRealtimeService.finalizeConversation.bind(openAIRealtimeService),
  clearConversationContext: openAIRealtimeService.clearSession.bind(openAIRealtimeService),
};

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

dotenv.config({ quiet: true });

// const VERBOSE_SERVER_LOGS = process.env.VERBOSE_SERVER_LOGS === 'true';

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
  isResponding: boolean;
  pendingHangup: boolean;
  hangupReason: string | undefined;
  hangupTimer: ReturnType<typeof setTimeout> | undefined;
}

interface SessionContext {
  leadId: string | undefined;
  leadData: unknown;
  projectsData: unknown[] | undefined;
  organizationToken: string;
  agentName?: string;
  onEndCallRequested?: (reason: string) => void;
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
    description: 'Save conversation summary and lead requirements to CRM. Call after gathering key info.',
    parameters: {
      type: 'object',
      properties: {
        leadId: { type: 'string', description: 'The ID of the lead' },
        summary: { type: 'string', description: 'Concise summary: requirements, budget, preferences, timeline' },
        requirements: {
          type: 'object',
          properties: {
            propertyType: { type: 'string' },
            budget: { type: 'string' },
            location: { type: 'string' },
            bedrooms: { type: 'string' },
            otherRequirements: { type: 'string' },
          },
        },
      },
      required: ['leadId', 'summary'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_inventory_overview',
    description: 'Get organization-wide inventory summary using only active projects and available units. Do not use this for sold, hold, resell, registry, or strong-hold stock.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_project_information',
    description: 'Get project details limited to active sale inventory: total blocks, total units, available units, rate-per-square-yard range, and available-unit samples. Do not use this for sold, hold, resell, registry, or strong-hold stock.',
    parameters: {
      type: 'object',
      properties: {
        projectName: { type: 'string', description: 'Project name (or partial name)' },
      },
      required: ['projectName'],
    },
  },
  {
    type: 'function' as const,
    name: 'end_call',
    description: 'End the phone call after a short closing line once the conversation is complete or the lead asks to disconnect.',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', description: 'Short reason for ending the call' },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'search_available_properties',
    description: 'Search only available units across all projects. Budget filters are total budget in INR, calculated as area in square yards multiplied by the CRM rate per square yard.',
    parameters: {
      type: 'object',
      properties: {
        minBudget: { type: 'number', description: 'Minimum budget in INR' },
        maxBudget: { type: 'number', description: 'Maximum budget in INR' },
        propertyType: { type: 'string', description: 'Unit size filter (e.g. "2BHK", "1200 sq ft")' },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'check_unit_availability',
    description: 'Check only real-time available units in a specific project. Budget must be understood as area in square yards multiplied by the CRM rate per square yard.',
    parameters: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'Project ID' },
        unitType: { type: 'string', description: 'Optional size/type filter' },
      },
      required: ['projectId'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_block_units',
    description: 'Get only available units in a specific block within a project. Returns unit number, size, dimensions, rate per square yard, and estimated total budget. Do not return sold, hold, resell, registry, or strong-hold units.',
    parameters: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'Project ID' },
        blockName: { type: 'string', description: 'Block name (e.g. "Block A", "Sector 1")' },
      },
      required: ['projectId', 'blockName'],
    },
  },
  {
    type: 'function' as const,
    name: 'schedule_site_visit',
    description: 'Create a site visit for the current lead and convert that lead into a deal with deal stage "Site Visit". Use only after the lead agrees on a visit date and time.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Visit date in YYYY-MM-DD format' },
        time: { type: 'string', description: 'Visit time in HH:mm or human-readable format' },
        projectInterested: { type: 'string', description: 'Project name the lead wants to visit' },
        numberOfVisitors: { type: 'number', description: 'How many visitors will come to the site visit' },
        message: { type: 'string', description: 'Short note or confirmation details for the visit' },
      },
      required: ['date', 'time'],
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
    onSessionReady: SessionReadyCallback,
    onAudioDone?: () => void,
    onSpeechStarted?: () => void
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
      isResponding: false,
      pendingHangup: false,
      hangupReason: undefined,
      hangupTimer: undefined,
    };

    activeSessions.set(callId, session);

    ws.on('open', () => {
      console.log(`[OpenAI] Realtime WebSocket connected for call ${callId.substring(0, 16)}...`);

      const agentName = context.agentName?.trim() || 'AI Agent';
      let systemInstructions = AI_PROMPTS.system.replace(
        'You are the assigned AI real estate sales agent',
        `You are ${agentName}, the assigned AI real estate sales agent`
      );
      if (context.leadData && typeof context.leadData === 'object') {
        const lead = context.leadData as Record<string, unknown>;
        systemInstructions += `\n\nLead Information:\n- Name: ${lead.full_name || lead.name || 'Not provided'}\n- Phone: ${lead.phone || 'Not provided'}\n- Email: ${lead.email || 'Not provided'}\n- Current Status: ${lead.status || 'Not provided'}\n- Previous Notes: ${lead.description || 'None'}`;
      }
      if (context.projectsData && context.projectsData.length > 0) {
        systemInstructions += `\n\nInventory Snapshot:\n- Total active projects: ${context.projectsData.length}`;
        systemInstructions += `\n- Project names: ${context.projectsData.map((p: unknown) => {
          const project = p as Record<string, unknown>;
          return String(project.name || 'Unknown');
        }).join(', ')}`;
        systemInstructions += `\n\nOUR PROJECTS (ONLY discuss these - never mention properties we don't have):\n${context.projectsData.map((p: unknown) => {
          const project = p as Record<string, unknown>;
          const parts = [`- ${project.name || 'Unknown'} (ID: ${project.id})`];
          if (project.address) parts.push(`  Location: ${project.address}`);
          if (project.description) parts.push(`  ${project.description}`);
          if (project.total_units) parts.push(`  Total: ${project.total_units} units, Available: ${project.available_units}`);
          if (project.total_blocks) parts.push(`  Blocks: ${project.total_blocks}`);
          if (project.rate_per_sq_yard_range) {
            const pr = project.rate_per_sq_yard_range as Record<string, number>;
            parts.push(`  Rate: ₹${pr.min?.toLocaleString('en-IN')} - ₹${pr.max?.toLocaleString('en-IN')} per sq yard`);
          }
          return parts.join('\n');
        }).join('\n')}`;
      } else {
        systemInstructions += `\n\nNOTE: No project data loaded. Use get_project_information tool to fetch details when the lead asks about any project.`;
      }
      systemInstructions += `\n\nIMPORTANT BEHAVIOR:\n- Never say "system me data load ho raha hai", "shayad data load ho raha hai", or similar guesses\n- If the lead asks which projects we have or how many projects we have, answer from the inventory snapshot above or call get_inventory_overview immediately\n- Your very first spoken response must include your name, MaxPine Group, and the reason for the call\n- When the conversation is complete, or if the lead says to cut/end the call, give one short polite closing line and then use the end_call tool\n- Only discuss AVAILABLE inventory. Do not mention sold, hold, strong hold, registry, resell, or other unavailable stock unless the lead directly asks and even then say you are only checking currently available units\n- CRM pricing is RATE PER SQUARE YARD. Whenever you discuss budget or unit cost, calculate total budget as area in square yards multiplied by the rate per square yard returned by the tool\n- Never speak the CRM rate as if it were the total unit cost. If area or total budget is unclear, clarify that the shown rate is per square yard\n- When a lead confirms a site visit date and time, use schedule_site_visit so the visit is created in CRM and the lead is converted into a deal\n\n⚠️ DATA-ONLY ANSWERS — LEGAL REQUIREMENT:\n- The project details shown above (name, description, address, units, blocks, prices, availability) are the ONLY facts you know about our projects\n- If the lead asks about RERA, approvals, amenities, possession date, construction quality, legal status, or anything NOT listed above — say: "Yeh detail mere paas abhi available nahi hai, main aapki team se confirm karwa dungi" or "Iske liye aap hamare sales team se baat kar sakte hain"\n- NEVER say "haan" or "yes" to any factual project question unless that exact information is present in the project data above\n- If description field says something specific, you CAN share that. But do not add, assume, or extend beyond what is written`;

      const sessionConfig = {
        type: 'session.update',
        session: {
          modalities: ['text', 'audio'],
          voice: 'shimmer',
          instructions: systemInstructions,
          input_audio_format: 'pcm16',
          output_audio_format: 'pcm16',
          input_audio_transcription: { model: 'whisper-1' },
          turn_detection: {
            type: 'server_vad',
            threshold: 0.7,
            prefix_padding_ms: 300,
            silence_duration_ms: 500,
            create_response: true,
            interrupt_response: true,
          },
          tools: CRM_TOOLS,
          tool_choice: 'auto',
          max_response_output_tokens: 500,
        },
      };

      ws.send(JSON.stringify(sessionConfig));
    });

    ws.on('message', async (data: WebSocket.Data) => {
      try {
        const event = JSON.parse(data.toString());
        await handleRealtimeEvent(event, session, context, onAudioDelta, onSessionReady, onAudioDone, onSpeechStarted);
      } catch (err) {
        console.error('[OpenAI] Error handling Realtime event:', err);
      }
    });

    ws.on('error', (err) => {
      console.error(`[OpenAI] Realtime WebSocket error for call ${callId.substring(0, 16)}:`, err.message);
    });

    ws.on('close', (code, reason) => {
      if (session.hangupTimer) {
        clearTimeout(session.hangupTimer);
      }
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

        // Cancel only if the model is actively speaking; otherwise it can cut responses mid-sentence.
        if (session.isResponding) {
          ws.send(JSON.stringify({ type: 'response.cancel' }));
        }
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
        .map((msg) => `${msg.role === 'user' ? 'Lead' : String(context.agentName || 'AI Agent')}: ${msg.text}`)
        .join('\n');

      if (!OPENAI_API_KEY) return;

      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

      const summaryCompletion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `Return valid JSON with keys "summary" and "requirements". "summary" must be a simple plain-language 3-5 line summary of what the lead and AI discussed, with no jargon and no marketing language. "requirements" must be an object with any useful fields like budget, propertyType, location, timeline, interestLevel, nextStep. Summarize this phone conversation between ${String(context.agentName || 'AI Agent')} (AI agent) and a lead.`,
          },
          { role: 'user', content: conversationText },
        ],
        max_tokens: 300,
        temperature: 0.7,
      });

      const responseText = summaryCompletion.choices[0]?.message?.content || '';
      let parsedSummary = responseText;
      let parsedRequirements: Record<string, unknown> | undefined;

      try {
        const parsed = JSON.parse(responseText) as { summary?: string; requirements?: Record<string, unknown> };
        parsedSummary = parsed.summary || responseText;
        parsedRequirements = parsed.requirements;
      } catch {
        parsedSummary = responseText;
      }

      if (parsedSummary) {
        await crmDataService.updateLeadDescription(context.leadId as string, parsedSummary, parsedRequirements);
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
  onSessionReady: SessionReadyCallback,
  onAudioDone?: () => void,
  onSpeechStarted?: () => void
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
        session.isResponding = true;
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
        if (shouldTriggerHangupFromUserText(userText) && session.ws.readyState === WebSocket.OPEN) {
          session.pendingHangup = true;
          session.hangupReason = 'Lead requested to end the call';
          scheduleHangup(session, context, 7000);
          if (session.isResponding) {
            session.ws.send(JSON.stringify({ type: 'response.cancel' }));
          }
          session.ws.send(JSON.stringify({
            type: 'conversation.item.create',
            item: {
              type: 'message',
              role: 'user',
              content: [{
                type: 'input_text',
                text: 'The lead asked to end the call. Reply with one short polite closing sentence in Hindi or Hinglish, then end the call.',
              }],
            },
          }));
          session.ws.send(JSON.stringify({ type: 'response.create' }));
        }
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
      // Avoid cutting an ongoing assistant sentence on false-positive barge-ins.
      if (!session.isResponding) {
        onSpeechStarted?.();
      }
      break;

    case 'response.audio.done':
      onAudioDone?.();
      session.isResponding = false;
      if (session.pendingHangup) {
        triggerHangup(session, context);
      }
      break;

    case 'input_audio_buffer.speech_stopped':
    case 'input_audio_buffer.committed':
    case 'response.created':
    case 'response.done':
    case 'response.output_item.added':
    case 'response.output_item.done':
    case 'response.content_part.added':
    case 'response.content_part.done':
      break;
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

  try {
    switch (fnName) {
      case 'update_lead_description': {
        if (!context.leadId) {
          resultContent = JSON.stringify({ success: false, message: 'No lead ID available' });
          break;
        }
        await crmDataService.updateLeadDescription(
          context.leadId,
          args.summary as string,
          args.requirements as Record<string, unknown> | undefined
        );
        resultContent = JSON.stringify({ success: true, message: 'Lead description updated' });
        break;
      }

      case 'get_project_information': {
        const projectInfo = await crmDataService.getProjectInfo(
          args.projectName as string,
          context.organizationToken
        );
        resultContent = projectInfo
          ? JSON.stringify(projectInfo)
          : JSON.stringify({ error: 'Project not found. Tell the lead you will check and call back.' });
        break;
      }

      case 'get_inventory_overview': {
        const inventoryOverview = await crmDataService.getInventoryOverview(context.organizationToken);
        resultContent = JSON.stringify(inventoryOverview);
        break;
      }

      case 'end_call': {
        session.pendingHangup = true;
        session.hangupReason = String(args.reason || 'conversation_completed');
        scheduleHangup(session, context, 6000);
        resultContent = JSON.stringify({
          success: true,
          message: 'Call will be ended after the closing line is delivered.',
          reason: args.reason || 'conversation_completed',
        });
        break;
      }

      case 'search_available_properties': {
        const propertyFilters = {
          ...(args.minBudget !== undefined ? { minBudget: args.minBudget as number } : {}),
          ...(args.maxBudget !== undefined ? { maxBudget: args.maxBudget as number } : {}),
          ...(args.propertyType !== undefined ? { propertyType: args.propertyType as string } : {}),
        };
        const results = await crmDataService.searchAvailableProperties(
          context.organizationToken,
          propertyFilters
        );
        resultContent = results.length > 0
          ? JSON.stringify({ count: results.length, units: results })
          : JSON.stringify({ count: 0, message: 'No matching units found in our current inventory.' });
        break;
      }

      case 'check_unit_availability': {
        const availability = await crmDataService.checkUnitAvailability(
          args.projectId as string,
          args.unitType as string | undefined
        );
        resultContent = JSON.stringify(availability);
        break;
      }

      case 'get_block_units': {
        const blockData = await crmDataService.getBlockUnits(
          args.projectId as string,
          args.blockName as string
        );
        resultContent = JSON.stringify(blockData);
        break;
      }

      case 'schedule_site_visit': {
        if (!context.leadId) {
          resultContent = JSON.stringify({ success: false, message: 'No lead ID available' });
          break;
        }
        const visitResult = await crmDataService.scheduleSiteVisitAndConvertLead(
          context.leadId,
          {
            date: args.date as string,
            time: args.time as string,
            ...(args.projectInterested !== undefined ? { projectInterested: args.projectInterested as string } : {}),
            ...(args.numberOfVisitors !== undefined ? { numberOfVisitors: args.numberOfVisitors as number } : {}),
            ...(args.message !== undefined ? { message: args.message as string } : {}),
          }
        );
        resultContent = JSON.stringify(visitResult);
        break;
      }

      default:
        resultContent = JSON.stringify({ error: `Unknown function: ${fnName}` });
    }
  } catch (error) {
    console.error(`[OpenAI] Error in ${fnName}:`, error);
    resultContent = JSON.stringify({ error: `Failed to execute ${fnName}` });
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

function scheduleHangup(session: RealtimeSession, context: SessionContext, delayMs: number): void {
  if (session.hangupTimer) {
    clearTimeout(session.hangupTimer);
  }

  session.hangupTimer = setTimeout(() => {
    triggerHangup(session, context);
  }, delayMs);
}

function triggerHangup(session: RealtimeSession, context: SessionContext): void {
  if (!session.pendingHangup) {
    return;
  }

  session.pendingHangup = false;
  if (session.hangupTimer) {
    clearTimeout(session.hangupTimer);
    session.hangupTimer = undefined;
  }

  context.onEndCallRequested?.(session.hangupReason || 'conversation_completed');
}

function shouldTriggerHangupFromUserText(text: string): boolean {
  const normalized = text.toLowerCase();
  return [
    'cut the call',
    'call cut',
    'call kaat',
    'call kat',
    'band karo',
    'phone rakho',
    'phone rakhiye',
    'disconnect',
    'hang up',
  ].some((phrase) => normalized.includes(phrase));
}

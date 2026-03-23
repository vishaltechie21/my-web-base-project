import axios from 'axios';
import type { Server as HttpServer } from 'http';
import WebSocket, { WebSocketServer } from 'ws';
import { openAIRealtimeService, openAIService } from './openAIService.js';
import { crmDataService } from './crmDataService.js';
import {
  sipService,
  mulawBufferToLinear,
  resamplePcm16,
} from './sipService.js';
import type { SipCallSession } from './sipService.js';
import { CallerDeskService } from './callerdeskService.js';
import { supabase } from '../config/database.js';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const SIP_USERNAME = process.env.SIP_USERNAME || '';
const CALLERDESK_AI_API_KEY = process.env.CALLERDESK_AI_API_KEY || '';
const CALLERDESK_AI_DESKPHONE = process.env.CALLERDESK_AI_DESKPHONE || '';
const CALLERDESK_AI_AGENT_NUMBER = process.env.CALLERDESK_AI_AGENT_NUMBER || '';

const EXOTEL_RATE = 8000;
const VOBIZ_STREAM_RATE = 16000;
const OPENAI_RATE = 24000;
const VOBIZ_OUTBOUND_CHUNK_MS = 40;

interface AiCallContext {
  leadId: string | undefined;
  agentId: string;
  agentName: string;
  organizationToken: string;
  provider: AiCallingProvider;
  leadData: unknown;
  startTime: Date;
  status: 'initiated' | 'ringing' | 'answered' | 'completed' | 'failed';
  endTime: Date | undefined;
  sipCallId: string | undefined;
  openaiSession: {
    sendAudio: (base64Pcm16: string) => void;
    sendText: (text: string) => void;
    close: () => void;
  } | undefined;
}

const callContexts = new Map<string, AiCallContext>();
const recentlyEndedCalls = new Map<string, { endTime: Date; status: 'completed' | 'failed' }>();

/** Map SIP Call-ID back to our internal call reference */
const sipCallIdToRef = new Map<string, string>();
const hangupInProgress = new Set<string>();
const finalizedCallKeys = new Set<string>();
const vobizStreamIdToCallSid = new Map<string, string>();
const vobizCallSidToStream = new Map<string, {
  ws: WebSocket;
  streamId: string;
  sampleRate: number;
  contentType: string;
  chunkSequence: number;
}>();
/** Per-call outbound audio accumulation buffer for jitter-free playback */
const vobizOutboundBuffers = new Map<string, { data: Buffer }>();
let vobizWssInitialized = false;

type AiCallingProvider = 'callerdesk' | 'vobiz';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getPreferredProvider(): AiCallingProvider {
  const raw = String(process.env.AI_CALLING_PROVIDER || '').trim().toLowerCase();
  if (raw === 'vobiz') return 'vobiz';
  return 'callerdesk';
}

function resolvePublicBaseUrl(): string {
  const baseUrl =
    process.env.AI_CALLING_BASE_URL;
  if (!baseUrl) {
    throw new Error('BASE_URL or AI_CALLING_BASE_URL is required');
  }
  return baseUrl.replace(/\/$/, '');
}

function resolvePublicWebSocketUrl(pathname: string): string {
  const baseUrl = resolvePublicBaseUrl();
  if (baseUrl.startsWith('https://')) {
    return `wss://${baseUrl.slice('https://'.length)}${pathname}`;
  }
  if (baseUrl.startsWith('http://')) {
    return `ws://${baseUrl.slice('http://'.length)}${pathname}`;
  }
  return `${baseUrl}${pathname}`;
}

function resolveVobizCallBaseUrl(): string {
  const configuredUrl = String(process.env.VOBIZ_CALL_URL || '').trim();
  const authId = String(process.env.VOBIZ_AUTH_ID || '').trim();

  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, '');
  }

  if (!authId) {
    throw new Error('VOBIZ_CALL_URL or VOBIZ_AUTH_ID is required');
  }

  return `https://api.vobiz.ai/api/v1/Account/${authId}/Call`;
}

function extractVobizCallSid(body: Record<string, unknown> | { CallSid?: string }): string {
  const direct = (body as { CallSid?: unknown }).CallSid;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();

  const candidates: Array<unknown> = [
    (body as Record<string, unknown>).CallUUID,
    (body as Record<string, unknown>).call_uuid,
    (body as Record<string, unknown>).callUUID,
    (body as Record<string, unknown>).uuid,
    (body as Record<string, unknown>).request_uuid,
    (body as Record<string, unknown>).requestUUID,
    (body as Record<string, unknown>).call_uuid,
    (body as Record<string, unknown>).call_id,
    (body as Record<string, unknown>).x_call_id,
    (body as Record<string, unknown>).header_call_uuid,
  ];

  for (const v of candidates) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function markCallEnded(callSid: string, status: 'completed' | 'failed'): void {
  const context = callContexts.get(callSid);
  const endTime = new Date();
  const vobizStream = vobizCallSidToStream.get(callSid);

  if (context) {
    if (context.openaiSession) {
      context.openaiSession.close();
    }
    context.status = status;
    context.endTime = endTime;
    callContexts.delete(callSid);
  }

  if (vobizStream) {
    vobizStreamIdToCallSid.delete(vobizStream.streamId);
    vobizCallSidToStream.delete(callSid);
  }

  vobizOutboundBuffers.delete(callSid);
  recentlyEndedCalls.set(callSid, { endTime, status });
  openAIService.clearConversationContext(callSid);
}

async function loadRealtimeContextData(context: AiCallContext): Promise<{ leadData: unknown; projectsData: unknown[] }> {
  let leadData = context.leadData;
  let projectsData: unknown[] = [];

  if (context.leadId) {
    try {
      const crmData = await crmDataService.getLeadData(context.leadId);
      leadData = typeof leadData === 'object' && leadData !== null
        ? { ...(leadData as object), ...(crmData as object) }
        : crmData;
    } catch (err) {
      console.error('[AI Call] Error loading CRM data:', err);
    }
  }

  if (context.organizationToken) {
    try {
      const rawProjects = await crmDataService.getProjectsData(context.organizationToken);
      const enriched = await Promise.all(
        rawProjects.map(async (p) => {
          try {
            const stats = await crmDataService.getProjectInventoryStats((p as Record<string, unknown>).id as string);
            return { ...p, ...stats };
          } catch {
            return p;
          }
        })
      );
      projectsData = enriched;
    } catch (err) {
      console.error('[AI Call] Error loading projects data:', err);
    }
  }

  return { leadData, projectsData };
}

function buildRealtimeIntroPrompt(agentName: string, leadData: unknown): string {
  const leadRecord = leadData && typeof leadData === 'object' ? leadData as Record<string, unknown> : {};
  const resolvedLeadName = String(leadRecord.full_name || leadRecord.name || leadRecord.first_name || '').trim();
  return resolvedLeadName
    ? `Start the call with a short, natural introduction in Hindi or Hinglish. In the first response, clearly say that you are ${agentName} from MaxPine Group, that you are calling regarding the lead's property enquiry or requirement, and then politely ask if you are speaking with ${resolvedLeadName} ji. Use feminine phrasing. After that, pause and wait for the lead's response.`
    : `Start the call with a short, natural introduction in Hindi or Hinglish. In the first response, clearly say that you are ${agentName} from MaxPine Group and that you are calling regarding the lead's property enquiry or requirement. Then politely confirm you are speaking with the lead. Use feminine phrasing. After that, pause and wait for the lead's response.`;
}

async function finalizeRealtimeCall(callKey: string, context: AiCallContext | undefined): Promise<void> {
  if (!context) return;
  if (finalizedCallKeys.has(callKey)) return;
  finalizedCallKeys.add(callKey);
  try {
    await openAIService.finalizeConversation(callKey, {
      leadId: context.leadId,
      agentId: context.agentId,
      agentName: context.agentName,
      organizationToken: context.organizationToken,
    });
  } catch (err) {
    console.error('[AI Call] Error finalizing conversation:', err);
    finalizedCallKeys.delete(callKey);
  }
}

function normalizeIndianPhone(value: unknown): string {
  const digits = String(value || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

async function resolveInboundVobizContext(body: Record<string, unknown>): Promise<AiCallContext | null> {
  const routeOrganizationToken = String(body.route_organization_token || '').trim();
  const routeAgentId = String(body.route_agent_id || '').trim();
  const fallbackOrganizationToken = String(process.env.VOBIZ_INBOUND_ORGANIZATION_TOKEN || '').trim();
  const fallbackAgentId = String(process.env.VOBIZ_INBOUND_AGENT_ID || '').trim();
  const organizationToken = routeOrganizationToken || fallbackOrganizationToken;
  const requestedAgentId = routeAgentId || fallbackAgentId;

  let organizationId = '';

  if (organizationToken) {
    const { data: organization } = await supabase
      .from('users')
      .select('id, organization_token')
      .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
      .eq('role', 'organization')
      .maybeSingle();

    if (organization?.id) {
      organizationId = organization.id;
    }
  }

  let agentQuery = supabase
    .from('users')
    .select('id, name, preferences, organization_id')
    .eq('role', 'agent');

  if (requestedAgentId) {
    agentQuery = agentQuery.eq('id', requestedAgentId);
  } else if (organizationId) {
    agentQuery = agentQuery.eq('organization_id', organizationId);
  }

  const { data: agentRows } = await agentQuery.limit(requestedAgentId ? 1 : 25);
  const agents = Array.isArray(agentRows) ? agentRows : (agentRows ? [agentRows] : []);

  const resolvedAgent = agents.find((agent) => {
    const prefs = (agent.preferences && typeof agent.preferences === 'object')
      ? agent.preferences as Record<string, unknown>
      : {};
    return String(prefs.ai_calling_provider || '').trim().toLowerCase() === 'vobiz';
  }) || agents[0];

  if (!resolvedAgent?.id) {
    console.warn('[AI Call] No inbound VOBIZ AI agent could be resolved');
    return null;
  }

  const inboundFrom = normalizeIndianPhone(body.From || body.from);
  let leadId: string | undefined;
  let leadData: unknown;

  if (inboundFrom) {
    let leadQuery = supabase
      .from('leads')
      .select('id, full_name, first_name, last_name, phone, mobile, status, description, organization_id')
      .or(`phone.like.%${inboundFrom},mobile.like.%${inboundFrom}`)
      .order('created_at', { ascending: false })
      .limit(5);

    if (organizationId) {
      leadQuery = leadQuery.eq('organization_id', organizationId);
    }

    const { data: leadRows } = await leadQuery;
    const matchingLead = Array.isArray(leadRows)
      ? leadRows.find((lead) => normalizeIndianPhone(lead.phone || lead.mobile) === inboundFrom) || leadRows[0]
      : null;

    if (matchingLead?.id) {
      leadId = matchingLead.id;
      leadData = matchingLead;
    }
  }

  return {
    leadId,
    agentId: resolvedAgent.id,
    agentName: resolvedAgent.name?.trim() || 'AI Agent',
    organizationToken: organizationToken || '',
    provider: 'vobiz',
    leadData,
    startTime: new Date(),
    status: 'answered',
    endTime: undefined,
    sipCallId: undefined,
    openaiSession: undefined,
  };
}

// ---------------------------------------------------------------------------
// Params
// ---------------------------------------------------------------------------

interface InitiateCallParams {
  organizationToken: string;
  leadId?: string;
  phoneNumber: string;
  agentId: string;
  leadName?: string;
  leadData?: unknown;
  provider?: AiCallingProvider;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const aiCallingService = {
  /**
   * Initiate an AI-powered outbound call.
   * Supports both:
   * - CallerDesk SIP (OpenAI realtime)
   * - VOBIZ webhook flow (TTS + OpenAI text)
   */
  initiateCall: async (params: InitiateCallParams): Promise<{
    success: boolean;
    callSid: string;
    message: string;
    error?: string;
  }> => {
    let provider: AiCallingProvider | undefined = params.provider;

    if (!provider) {
      try {
        const { data: agentRow, error: agentError } = await supabase
          .from('users')
          .select('preferences')
          .eq('id', params.agentId)
          .maybeSingle();

        if (!agentError && agentRow?.preferences && typeof agentRow.preferences === 'object') {
          const pref = agentRow.preferences as Record<string, unknown>;
          const raw = String(pref.ai_calling_provider || '').trim().toLowerCase();
          if (raw === 'vobiz' || raw === 'callerdesk') {
            provider = raw;
          }
        }
      } catch {
        // ignore; fallback below
      }
    }

    if (!provider) {
      provider = getPreferredProvider();
    }

    if (provider === 'vobiz') {
      return aiCallingService.initiateVobizCall(params);
    }
    return aiCallingService.initiateCallerDeskCall(params);
  },

  initiateVobizCall: async (params: InitiateCallParams): Promise<{
    success: boolean;
    callSid: string;
    message: string;
    error?: string;
  }> => {
    try {
      const { data: agent } = await supabase
        .from('users')
        .select('name')
        .eq('id', params.agentId)
        .eq('role', 'agent')
        .maybeSingle();

      const agentName = agent?.name?.trim() || 'AI Agent';
      let targetNumber = params.phoneNumber.trim();

      if (!targetNumber.startsWith('+')) {
        const digits = targetNumber.replace(/[^\d]/g, '');
        targetNumber = digits.length === 10 ? `+91${digits}` : `+${digits}`;
      }

      const baseUrl = process.env.AI_CALLING_BASE_URL;

      if (!baseUrl) {
        throw new Error('AI_CALLING_BASE_URL (or BASE_URL) is required');
      }

      const cleanBaseUrl = baseUrl.replace(/\/$/, '');
      const outboundAnswerUrl = `${cleanBaseUrl}/api/ai-calling/webhook/outbound`;
      const outboundHangupUrl = `${cleanBaseUrl}/api/ai-calling/webhook/status`;

      const vobizCallUrl = process.env.VOBIZ_CALL_URL;
      const vobizAuthId = process.env.VOBIZ_AUTH_ID;
      const vobizAuthToken = process.env.VOBIZ_AUTH_TOKEN;
      const vobizCallerId = process.env.VOBIZ_CALLER_ID;

      if (!vobizCallUrl || !vobizAuthId || !vobizAuthToken || !vobizCallerId) {
        return {
          success: false,
          callSid: '',
          message: 'VOBIZ is not configured (missing VOBIZ_* env vars)',
          error: 'VOBIZ_NOT_CONFIGURED',
        };
      }

      const response = await axios.post(
        vobizCallUrl,
        {
          from: vobizCallerId,
          to: targetNumber,
          answer_url: outboundAnswerUrl,
          hangup_url: outboundHangupUrl,
          method: 'POST',
        },
        {
          headers: {
            'X-Auth-ID': vobizAuthId,
            'X-Auth-Token': vobizAuthToken,
            'Content-Type': 'application/json',
          },
        }
      );

      const callSid: string =
        (typeof response.data?.uuid === 'string' && response.data.uuid) ||
        (typeof response.data?.request_uuid === 'string' && response.data.request_uuid) ||
        `vobiz-${Date.now()}`;

      console.log('[AI Call] VOBIZ outbound call initiated', {
        callSid,
        vobizCallUrl,
        answerUrl: outboundAnswerUrl,
        hangupUrl: outboundHangupUrl,
      });

      const context: AiCallContext = {
        leadId: params.leadId ?? undefined,
        agentId: params.agentId,
        agentName,
        organizationToken: params.organizationToken,
        provider: 'vobiz',
        leadData: params.leadData ?? undefined,
        startTime: new Date(),
        status: 'initiated',
        endTime: undefined,
        sipCallId: undefined,
        openaiSession: undefined,
      };
      callContexts.set(callSid, context);

      return {
        success: true,
        callSid,
        message: 'Call initiated via VOBIZ successfully',
      };
    } catch (error: unknown) {
      console.error('❌ VOBIZ Call Error:', error);
      return {
        success: false,
        callSid: '',
        message: 'Failed to initiate call via VOBIZ',
        error: error instanceof Error ? error.message : 'Something went wrong',
      };
    }
  },

  /**
   * Handle when outbound call is answered
   */

  handleInboundCall: async (body: Record<string, unknown>): Promise<string> => {
    const callSid = extractVobizCallSid(body);
    console.log('[AI Call] VOBIZ inbound webhook payload:', JSON.stringify(body));

    if (!callSid) {
      return `<?xml version="1.0" encoding="UTF-8"?><Response><Hangup /></Response>`;
    }

    let context = callContexts.get(callSid);
    if (!context) {
      const resolvedContext = await resolveInboundVobizContext(body);
      if (!resolvedContext) {
        console.warn('[AI Call] Unable to resolve inbound VOBIZ context');
        return `<?xml version="1.0" encoding="UTF-8"?><Response><Hangup /></Response>`;
      }
      context = resolvedContext;
      callContexts.set(callSid, context);
    } else {
      context.status = 'answered';
    }

    const streamUrl = resolvePublicWebSocketUrl('/api/ai-calling/vobiz-stream');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Stream bidirectional="true" keepCallAlive="true" contentType="audio/x-l16;rate=${VOBIZ_STREAM_RATE}" streamTimeout="86400">${escapeXml(streamUrl)}</Stream>
</Response>`;
    console.log('[AI Call] VOBIZ inbound XML response:', xml);
    return xml;
  },

  handleOutboundCall: async (body: { CallSid?: string; [key: string]: unknown }): Promise<string> => {
    const callSid = extractVobizCallSid(body);
    console.log('[AI Call] VOBIZ outbound webhook payload:', JSON.stringify(body));
    console.log('[AI Call] VOBIZ outbound extracted callSid:', callSid || '<missing>');

    const context = callSid ? callContexts.get(callSid) : undefined;
    console.log('📞 Vobiz Call Answered:', callSid);

    if (context) {
      context.status = 'answered';
    } else {
      console.warn('[AI Call] No VOBIZ context found for outbound webhook callSid');
    }

    const streamUrl = resolvePublicWebSocketUrl('/api/ai-calling/vobiz-stream');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Stream bidirectional="true" keepCallAlive="true" contentType="audio/x-l16;rate=${VOBIZ_STREAM_RATE}" streamTimeout="86400">${escapeXml(streamUrl)}</Stream>
</Response>`;
    console.log('[AI Call] VOBIZ outbound stream URL resolved', { callSid, streamUrl });
    console.log('[AI Call] VOBIZ outbound XML response:', xml);
    return xml;
},

  /**
   * Handle speech gathering and AI response
   */
  handleGather: async (
  body: Record<string, unknown>
): Promise<string> => {
    console.log('[AI Call] Legacy VOBIZ gather webhook hit while realtime stream mode is enabled:', JSON.stringify(body));
    return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Hangup />
</Response>`;
  },

  /**
   * Handle call status updates
   */
  handleCallStatus: async (body: Record<string, unknown>): Promise<void> => {
    console.log('[AI Call] VOBIZ status webhook payload:', JSON.stringify(body));
    const callStatus = String(
      (body.CallStatus as unknown) ||
      (body.call_status as unknown) ||
      (body.status as unknown) ||
      ''
    ).toLowerCase();
    const callSid = extractVobizCallSid(body);

    if (callStatus === 'completed' || callStatus === 'failed' || callStatus === 'busy' || callStatus === 'no-answer' || callStatus === 'no_answer') {
      const context = callContexts.get(callSid);

      if (context) {
        if (context.provider === 'vobiz') {
          await finalizeRealtimeCall(callSid, context);
        }
        markCallEnded(callSid, callStatus === 'completed' ? 'completed' : 'failed');
      }
    }
  },

  requestEndCall: async (callSid: string): Promise<void> => {
    const ctx = callContexts.get(callSid);

    // CallerDesk SIP path
    if (ctx?.provider === 'callerdesk' && ctx.sipCallId) {
      aiCallingService.endCall(ctx.sipCallId, 'user_requested');
      return;
    }

    // VOBIZ path: try provider hangup first, then always settle local state.
    if (ctx?.provider === 'vobiz') {
      await finalizeRealtimeCall(callSid, ctx);
      try {
        const vobizAuthId = process.env.VOBIZ_AUTH_ID;
        const vobizAuthToken = process.env.VOBIZ_AUTH_TOKEN;

        if (!vobizAuthId || !vobizAuthToken) {
          throw new Error('VOBIZ end-call credentials are missing');
        }

        const deleteUrl = `${resolveVobizCallBaseUrl()}/${encodeURIComponent(callSid)}/`;
        await axios.delete(deleteUrl, {
          headers: {
            'X-Auth-ID': vobizAuthId,
            'X-Auth-Token': vobizAuthToken,
          },
        });
        console.log(`[AI Call] VOBIZ hangup request sent for ${callSid}`);
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          console.log(`[AI Call] VOBIZ hangup skipped because provider no longer has active call ${callSid}`);
        } else {
          console.error('[AI Call] VOBIZ hangup request failed, closing locally:', error);
        }
      }

      markCallEnded(callSid, 'completed');
      return;
    }

    if (ctx?.sipCallId) {
      aiCallingService.endCall(ctx.sipCallId, 'user_requested');
      return;
    }

    markCallEnded(callSid, 'completed');
  },

  initializeVobizStreamServer: (server: HttpServer): void => {
    if (vobizWssInitialized) return;

    const wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
      try {
        const url = new URL(request.url || '/', 'http://localhost');
        if (url.pathname !== '/api/ai-calling/vobiz-stream') {
          return;
        }

        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } catch (error) {
        console.error('[AI Call] Failed to upgrade VOBIZ stream socket:', error);
        socket.destroy();
      }
    });

    wss.on('connection', (ws) => {
      console.log('[AI Call] VOBIZ stream socket connected');

      ws.on('message', async (raw) => {
        try {
          const event = JSON.parse(raw.toString()) as Record<string, unknown>;
          const eventType = String(event.event || '').toLowerCase();

          if (eventType === 'start') {
            const start = (event.start && typeof event.start === 'object')
              ? event.start as Record<string, unknown>
              : {};
            const mediaFormat = (start.mediaFormat && typeof start.mediaFormat === 'object')
              ? start.mediaFormat as Record<string, unknown>
              : {};
            const callSid = String(
              event.callId ||
              event.call_id ||
              event.call_uuid ||
              event.CallUUID ||
              event.RequestUUID ||
              start.callId ||
              start.call_id ||
              start.call_uuid ||
              ''
            ).trim();
            const streamId = String(event.streamId || event.stream_id || start.streamId || start.stream_id || '').trim();
            const media = (event.media && typeof event.media === 'object')
              ? event.media as Record<string, unknown>
              : {};
            const sampleRate = Number(
              media.sampleRate ||
              media.sample_rate ||
              mediaFormat.sampleRate ||
              mediaFormat.sample_rate ||
              VOBIZ_STREAM_RATE
            ) || VOBIZ_STREAM_RATE;
            const contentType = String(
              media.contentType ||
              media.content_type ||
              mediaFormat.encoding ||
              `audio/x-l16`
            );

            if (!callSid || !streamId) {
              console.warn('[AI Call] VOBIZ start event missing callSid/streamId', event);
              return;
            }

            vobizStreamIdToCallSid.set(streamId, callSid);
            vobizCallSidToStream.set(callSid, { ws, streamId, sampleRate, contentType, chunkSequence: 0 });
            await aiCallingService.handleVobizStreamStart(callSid);
            return;
          }

          if (eventType === 'media') {
            const mediaEvent = (event.media && typeof event.media === 'object')
              ? event.media as Record<string, unknown>
              : {};
            const streamId = String(event.streamId || event.stream_id || mediaEvent.streamId || mediaEvent.stream_id || '').trim();
            const callSid = vobizStreamIdToCallSid.get(streamId);
            const payload = typeof mediaEvent.payload === 'string' ? mediaEvent.payload : '';
            const sampleRate = Number(mediaEvent.sampleRate || mediaEvent.sample_rate || VOBIZ_STREAM_RATE) || VOBIZ_STREAM_RATE;
            const contentType = String(mediaEvent.contentType || mediaEvent.content_type || 'audio/x-l16');

            if (!callSid || !payload) return;
            aiCallingService.handleVobizIncomingAudio(callSid, Buffer.from(payload, 'base64'), sampleRate, contentType);
            return;
          }

          if (eventType === 'connected') {
            console.log('[AI Call] VOBIZ stream connected event received');
            return;
          }

          if (eventType === 'stop' || eventType === 'close') {
            const streamId = String(event.streamId || event.stream_id || '').trim();
            const callSid = vobizStreamIdToCallSid.get(streamId);
            if (callSid) {
              aiCallingService.handleVobizStreamStop(callSid);
            }
            return;
          }
        } catch (error) {
          console.error('[AI Call] Failed to process VOBIZ stream event:', error);
        }
      });

      ws.on('close', () => {
        for (const [callSid, stream] of vobizCallSidToStream.entries()) {
          if (stream.ws === ws) {
            vobizOutboundBuffers.delete(callSid);
            vobizCallSidToStream.delete(callSid);
            vobizStreamIdToCallSid.delete(stream.streamId);
          }
        }
      });
    });

    vobizWssInitialized = true;
    console.log('[AI Call] VOBIZ realtime stream server initialized at /api/ai-calling/vobiz-stream');
  },

  handleVobizStreamStart: async (callSid: string): Promise<void> => {
    const context = callContexts.get(callSid);
    const stream = vobizCallSidToStream.get(callSid);

    if (!context || !stream) {
      console.warn('[AI Call] Cannot start VOBIZ realtime bridge without context/stream', { callSid });
      return;
    }

    if (context.openaiSession) {
      return;
    }

    context.status = 'answered';
    const { leadData, projectsData } = await loadRealtimeContextData(context);
    context.leadData = leadData;

    const sendBufferedChunks = (sid: string): void => {
      const currentStream = vobizCallSidToStream.get(sid);
      const buf = vobizOutboundBuffers.get(sid);
      if (!buf || !currentStream || currentStream.ws.readyState !== WebSocket.OPEN) return;

      const sampleRate = currentStream.sampleRate || VOBIZ_STREAM_RATE;
      const bytesPerChunk = Math.max(320, Math.floor((sampleRate * 2 * VOBIZ_OUTBOUND_CHUNK_MS) / 1000));

      while (buf.data.length >= bytesPerChunk) {
        const chunk = buf.data.subarray(0, bytesPerChunk);
        buf.data = buf.data.subarray(bytesPerChunk);
        currentStream.chunkSequence += 1;
        currentStream.ws.send(JSON.stringify({
          event: 'playAudio',
          sequenceNumber: currentStream.chunkSequence,
          streamId: currentStream.streamId,
          media: {
            contentType: currentStream.contentType || 'audio/x-l16',
            sampleRate: sampleRate,
            payload: chunk.toString('base64'),
          },
        }));
      }
    };

    const openaiSession = openAIRealtimeService.createSession(
      callSid,
      {
        leadId: context.leadId,
        leadData,
        projectsData,
        organizationToken: context.organizationToken,
        agentName: context.agentName,
        onEndCallRequested: () => {
          void aiCallingService.requestEndCall(callSid);
        },
      },
      (base64Audio: string) => {
        const currentStream = vobizCallSidToStream.get(callSid);
        if (!currentStream || currentStream.ws.readyState !== WebSocket.OPEN) {
          return;
        }

        try {
          const pcm24 = Buffer.from(base64Audio, 'base64');
          const pcm16 = resamplePcm16(pcm24, OPENAI_RATE, currentStream.sampleRate || VOBIZ_STREAM_RATE);

          let buf = vobizOutboundBuffers.get(callSid);
          if (!buf) {
            buf = { data: Buffer.alloc(0) };
            vobizOutboundBuffers.set(callSid, buf);
          }
          buf.data = Buffer.concat([buf.data, pcm16]);
          sendBufferedChunks(callSid);
        } catch (err) {
          console.error('[AI Call] Error sending audio to VOBIZ stream:', err);
        }
      },
      () => {
        openaiSession.sendText(buildRealtimeIntroPrompt(context.agentName, leadData));
      },
      () => {
        const currentStream = vobizCallSidToStream.get(callSid);
        const buf = vobizOutboundBuffers.get(callSid);
        if (buf && buf.data.length > 0 && currentStream && currentStream.ws.readyState === WebSocket.OPEN) {
          currentStream.chunkSequence += 1;
          currentStream.ws.send(JSON.stringify({
            event: 'playAudio',
            sequenceNumber: currentStream.chunkSequence,
            streamId: currentStream.streamId,
            media: {
              contentType: currentStream.contentType || 'audio/x-l16',
              sampleRate: currentStream.sampleRate || VOBIZ_STREAM_RATE,
              payload: buf.data.toString('base64'),
            },
          }));
          buf.data = Buffer.alloc(0);
        }
      },
      () => {
        const buf = vobizOutboundBuffers.get(callSid);
        if (buf) buf.data = Buffer.alloc(0);
        const currentStream = vobizCallSidToStream.get(callSid);
        if (currentStream && currentStream.ws.readyState === WebSocket.OPEN) {
          currentStream.ws.send(JSON.stringify({
            event: 'clearAudio',
            streamId: currentStream.streamId,
          }));
        }
      }
    );

    context.openaiSession = openaiSession;
    console.log('[AI Call] VOBIZ realtime bridge started', { callSid, streamId: stream.streamId });
  },

  handleVobizIncomingAudio: (callSid: string, payload: Buffer, sampleRate: number, _contentType: string): void => {
    const context = callContexts.get(callSid);
    if (!context?.openaiSession || !payload.length) {
      return;
    }

    try {
      const pcm24 = resamplePcm16(payload, sampleRate, OPENAI_RATE);
      context.openaiSession.sendAudio(pcm24.toString('base64'));
    } catch (err) {
      console.error('[AI Call] Error forwarding VOBIZ audio to OpenAI:', err);
    }
  },

  handleVobizStreamStop: (callSid: string): void => {
    const stream = vobizCallSidToStream.get(callSid);
    if (stream) {
      vobizStreamIdToCallSid.delete(stream.streamId);
      vobizCallSidToStream.delete(callSid);
    }
    vobizOutboundBuffers.delete(callSid);
    console.log('[AI Call] VOBIZ stream stopped', { callSid });
  },

  initiateCallerDeskCall: async (params: InitiateCallParams): Promise<{
    success: boolean;
    callSid: string;
    message: string;
    error?: string;
  }> => {
    try {
      console.log('[AI Call] initiateCallerDeskCall started', {
        agentId: params.agentId,
        leadId: params.leadId ?? null,
        organizationTokenPresent: Boolean(params.organizationToken),
      });

      let targetNumber = params.phoneNumber.replace(/[^\d]/g, '');
      if (targetNumber.length === 10) {
        // ok
      } else if (targetNumber.startsWith('91') && targetNumber.length === 12) {
        targetNumber = targetNumber.substring(2);
      } else if (targetNumber.startsWith('+91')) {
        targetNumber = targetNumber.substring(3);
      }

      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role, organization_token')
        .or(`organization_token.eq.${params.organizationToken},callerdesk_token.eq.${params.organizationToken}`)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error('[AI Call] Organization not found');
        return { success: false, callSid: '', message: 'Organization not found', error: 'ORG_NOT_FOUND' };
      }

      const { data: agent } = await supabase
        .from('users')
        .select('id, name, profile_type')
        .eq('id', params.agentId)
        .eq('role', 'agent')
        .maybeSingle();

      const agentName = agent?.name?.trim() || 'AI Agent';

      let apiKey = CALLERDESK_AI_API_KEY;
      let deskphone = CALLERDESK_AI_DESKPHONE;

      if (!apiKey || !deskphone) {
        const config = await CallerDeskService.getOrganizationConfig(organization.id);
        if (!config || !config.api_key) {
          console.error('[AI Call] CallerDesk not configured');
          return {
            success: false,
            callSid: '',
            message: 'CallerDesk not configured for this organization',
            error: 'CONFIG_NOT_FOUND',
          };
        }

        apiKey = config.api_key;
        deskphone = config.phone_number || '';
      }

      if (!deskphone) {
        console.error('[AI Call] Deskphone missing');
        return {
          success: false,
          callSid: '',
          message: 'CallerDesk virtual number (deskphone) not configured',
          error: 'NO_DESKPHONE',
        };
      }

      const sipExtRaw = SIP_USERNAME;
      if (!sipExtRaw) {
        console.error('[AI Call] SIP_USERNAME not set');
        return { success: false, callSid: '', message: 'SIP extension not configured (SIP_USERNAME)', error: 'NO_SIP_EXT' };
      }
      const sipExt = sipExtRaw.replace(/^0+/, '');

      const envAgent = (CALLERDESK_AI_AGENT_NUMBER || '').replace(/\D/g, '').replace(/^91/, '').replace(/^0+/, '').slice(-10);
      const callRef = `ai-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      const context: AiCallContext = {
        leadId: params.leadId ?? undefined,
        agentId: params.agentId,
        agentName,
        organizationToken: params.organizationToken,
        provider: 'callerdesk',
        leadData: params.leadData ?? undefined,
        startTime: new Date(),
        status: 'initiated',
        endTime: undefined,
        sipCallId: undefined,
        openaiSession: undefined,
      };
      callContexts.set(callRef, context);

      const baseUrl = CallerDeskService.getBaseUrl();
      let deskphone10 = deskphone.replace(/\D/g, '').replace(/^91/, '').replace(/^0+/, '');
      if (deskphone10.length > 10) deskphone10 = deskphone10.slice(-10);
      const deskphoneForApi = deskphone10.length === 10 ? `0${deskphone10}` : deskphone10;

      let agentNum = sipExt;
      let memberId = '';

      try {
        const groupsUrl = `${baseUrl}/getgrouplist_v2?authcode=${encodeURIComponent(apiKey)}`;
        const groupsResp = await axios.get(groupsUrl);
        const groupsData = groupsResp.data;
        const groups: Array<{ group_id?: string; group_name?: string }> =
          (groupsData?.type === 'success' && Array.isArray(groupsData.data)) ? groupsData.data : [];

        type MemberInfo = { member_id: string; member_name: string; agent_phone: string };
        const allMembers: MemberInfo[] = [];

        for (const group of groups) {
          if (!group.group_id) continue;
          try {
            const detailUrl = `${baseUrl}/getgroupbyid_v2?authcode=${encodeURIComponent(apiKey)}&group_id=${encodeURIComponent(group.group_id)}`;
            const detailResp = await axios.get(detailUrl);
            const detailData = detailResp.data;
            const members: Array<{ member_id?: string; member_name?: string; agent_phone?: string }> =
              (detailData?.type === 'success' && Array.isArray(detailData.data?.members)) ? detailData.data.members : [];
            for (const m of members) {
              allMembers.push({
                member_id: m.member_id ?? '',
                member_name: m.member_name ?? '',
                agent_phone: m.agent_phone ?? '',
              });
            }
          } catch { /* skip group */ }
        }

        const normalizedSip = sipExt.replace(/^0+/, '');
        const match = allMembers.find(m => {
          const mp = (m.agent_phone ?? '').replace(/\D/g, '').replace(/^91/, '').replace(/^0+/, '');
          return mp === normalizedSip;
        });

        if (match) {
          agentNum = match.agent_phone.replace(/\D/g, '');
          memberId = match.member_id;
          console.log('[AI Call] CallerDesk member matched from SIP username', {
            memberId,
            agentNum,
          });
        } else {
          console.warn('[AI Call] No CallerDesk member matched the configured SIP extension', {
            sipExt,
            discoveredMembers: allMembers.length,
          });
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('[AI Call] Failed to fetch CallerDesk members:', msg);
      }

      if (envAgent) {
        if (!memberId) {
          agentNum = envAgent;
          console.log('[AI Call] Using CALLERDESK_AI_AGENT_NUMBER fallback because no memberId was resolved', {
            agentNum,
          });
        } else {
          console.log('[AI Call] CALLERDESK_AI_AGENT_NUMBER is set, but keeping resolved CallerDesk member routing', {
            memberId,
            resolvedAgentNum: agentNum,
            envAgent,
          });
        }
      }

      if (!memberId && !envAgent) {
        callContexts.delete(callRef);
        console.error('[AI Call] CallerDesk member resolution failed. Refusing to place AI call against an arbitrary account member.', {
          sipExt,
          agentNum,
        });
        return {
          success: false,
          callSid: '',
          message: 'CallerDesk member resolution failed for the configured SIP extension. Please verify the AI agent SIP/extension mapping or set CALLERDESK_AI_AGENT_NUMBER.',
          error: 'CALLERDESK_MEMBER_NOT_FOUND',
        };
      }

      const otherVariant = agentNum.length === 10 ? `0${agentNum}` : agentNum.replace(/^0+/, '');
      const toTry = otherVariant !== agentNum ? [agentNum, otherVariant] : [agentNum];
      for (const variant of toTry) {
        const statusUrl = `${baseUrl}/update-working-status-v2?authcode=${encodeURIComponent(apiKey)}&member_name=${encodeURIComponent(agentName)}&member_num=${encodeURIComponent(variant)}&direction=IVR&working_status=${encodeURIComponent('Login')}`;
        try {
          const statusResp = await axios.get(statusUrl);
          const statusData = statusResp.data;
          if (statusData?.type === 'success') {
            agentNum = variant;
            break;
          }
        } catch { /* try next */ }
      }

      let callUrl: string;
      if (memberId) {
        callUrl = `${baseUrl}/click_to_call_v4?authcode=${encodeURIComponent(apiKey)}&calling_party_b=${encodeURIComponent(targetNumber)}&deskphone=${encodeURIComponent(deskphoneForApi)}&call_from_did=1&member_id=${encodeURIComponent(memberId)}`;
        console.log('[AI Call] Using CallerDesk click_to_call_v4', {
          memberId,
          targetNumber,
          deskphoneForApi,
        });
      } else {
        callUrl = `${baseUrl}/click_to_call_v2?authcode=${encodeURIComponent(apiKey)}&calling_party_a=${encodeURIComponent(agentNum)}&calling_party_b=${encodeURIComponent(targetNumber)}&deskphone=${encodeURIComponent(deskphoneForApi)}&call_from_did=1`;
        console.log('[AI Call] Using CallerDesk click_to_call_v2', {
          agentNum,
          targetNumber,
          deskphoneForApi,
        });
      }

      const response = await axios.get(callUrl);
      const data = response.data;
      console.log('[AI Call] CallerDesk click_to_call response received', {
        type: data?.type ?? null,
        message: data?.message ?? null,
        error: data?.error ?? null,
        hasData: Boolean(data?.data),
      });

      if (data?.type !== 'success') {
        callContexts.delete(callRef);
        const errMsg = data?.message || data?.error || 'CallerDesk API returned non-success';
        console.error('[AI Call] CallerDesk API error:', errMsg);
        return { success: false, callSid: '', message: errMsg, error: 'CALLERDESK_ERROR' };
      }

      return {
        success: true,
        callSid: callRef,
        message: 'AI call initiated via CallerDesk',
      };
    } catch (error: unknown) {
      console.error('[AI Call] Error initiating call:', error);
      return {
        success: false,
        callSid: '',
        message: error instanceof Error ? error.message : 'Failed to initiate AI call',
      };
    }
  },

  handleSipCall: async (sipSession: SipCallSession): Promise<void> => {
    const sipCallId = sipSession.callId;

    let matchedRef: string | undefined;
    let matchedCtx: AiCallContext | undefined;
    for (const [ref, ctx] of callContexts) {
      if (!ctx.sipCallId) {
        matchedRef = ref;
        matchedCtx = ctx;
        break;
      }
    }

    if (!matchedRef || !matchedCtx) {
      matchedRef = `sip-${Date.now()}`;
      matchedCtx = {
        leadId: undefined,
        agentId: 'Shalini-ai-agent',
        agentName: 'AI Agent',
        organizationToken: '',
        provider: 'callerdesk',
        leadData: undefined,
        startTime: new Date(),
        status: 'answered',
        endTime: undefined,
        sipCallId: undefined,
        openaiSession: undefined,
      };
      callContexts.set(matchedRef, matchedCtx);
    }

    matchedCtx.sipCallId = sipCallId;
    matchedCtx.status = 'answered';
    sipCallIdToRef.set(sipCallId, matchedRef);

    const { leadData, projectsData } = await loadRealtimeContextData(matchedCtx);
    matchedCtx.leadData = leadData;

    const openaiSession = openAIRealtimeService.createSession(
      sipCallId,
      {
        leadId: matchedCtx.leadId,
        leadData,
        projectsData,
        organizationToken: matchedCtx.organizationToken,
        agentName: matchedCtx.agentName,
        onEndCallRequested: (reason: string) => {
          aiCallingService.endCall(sipCallId, reason);
        },
      },
      (base64Audio: string) => {
        try {
          const pcm24 = Buffer.from(base64Audio, 'base64');
          const pcm8 = resamplePcm16(pcm24, OPENAI_RATE, EXOTEL_RATE);
          sipService.sendLinearAudio(sipCallId, pcm8);
        } catch (err) {
          console.error('[AI Call] Error sending audio to SIP:', err);
        }
      },
      () => {
        openaiSession.sendText(buildRealtimeIntroPrompt(matchedCtx.agentName, leadData));
      }
    );

    matchedCtx.openaiSession = openaiSession;

    sipService.onAudioData((callId: string, mulawPayload: Buffer) => {
      if (callId !== sipCallId) return;
      try {
        const pcm8 = mulawBufferToLinear(mulawPayload);
        const pcm24 = resamplePcm16(pcm8, EXOTEL_RATE, OPENAI_RATE);
        const base64 = pcm24.toString('base64');
        openaiSession.sendAudio(base64);
      } catch (err) {
        console.error('[AI Call] Error forwarding audio to OpenAI:', err);
      }
    });
  },

  handleSipCallEnd: async (sipCallId: string): Promise<void> => {
    const ref = sipCallIdToRef.get(sipCallId);
    const ctx = ref ? callContexts.get(ref) : undefined;
    hangupInProgress.delete(sipCallId);

    if (ctx?.openaiSession) {
      ctx.openaiSession.close();
    }

    if (ctx) {
      await finalizeRealtimeCall(sipCallId, ctx);
    }

    if (ref) {
      sipCallIdToRef.delete(sipCallId);
      markCallEnded(ref, 'completed');
    }
    openAIService.clearConversationContext(sipCallId);
  },

  getCallStatus: async (callRef: string): Promise<Record<string, unknown> | null> => {
    const context = callContexts.get(callRef);
    if (!context) {
      const ended = recentlyEndedCalls.get(callRef);
      if (!ended) return null;
      const ageMs = Date.now() - ended.endTime.getTime();
      if (ageMs > 2 * 60 * 1000) {
        recentlyEndedCalls.delete(callRef);
        return null;
      }
      return {
        callSid: callRef,
        status: ended.status,
        sipCallId: null,
        startTime: null,
        endTime: ended.endTime.toISOString(),
      };
    }
    return {
      callSid: callRef,
      status: context.status,
      sipCallId: context.sipCallId || null,
      startTime: context.startTime.toISOString(),
    };
  },

  endCall: (sipCallId: string, reason: string): void => {
    if (hangupInProgress.has(sipCallId)) {
      return;
    }

    hangupInProgress.add(sipCallId);
    console.log(`[AI Call] Ending call ${sipCallId.substring(0, 16)}... Reason: ${reason}`);

    setTimeout(() => {
      try {
        sipService.hangup(sipCallId);
      } catch (error) {
        console.error('[AI Call] Error while hanging up SIP call:', error);
        hangupInProgress.delete(sipCallId);
      }
    }, 1200);
  },
};

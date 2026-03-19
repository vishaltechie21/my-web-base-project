import axios from 'axios';
import { openAIRealtimeService, openAIService } from './openAIService.js';
import { crmDataService } from './crmDataService.js';
import { AI_PROMPTS } from '../config/ai/prompts.js';
import { openaiAudioService } from './openai.audio.service.js';
import OpenAI from 'openai';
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
const OPENAI_RATE = 24000;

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

type AiCallingProvider = 'callerdesk' | 'vobiz';

type VobizChatRole = 'system' | 'user' | 'assistant';
type VobizChatMessage = { role: VobizChatRole; content: string };

const openai = new OpenAI({ apiKey: process.env.OPEN_AI_API_KEY });
const vobizChats = new Map<string, VobizChatMessage[]>();

function getPreferredProvider(): AiCallingProvider {
  const raw = String(process.env.AI_CALLING_PROVIDER || '').trim().toLowerCase();
  if (raw === 'vobiz') return 'vobiz';
  return 'callerdesk';
}

function resolvePublicBaseUrl(): string {
  const baseUrl =
    process.env.BASE_URL ||
    process.env.AI_CALLING_BASE_URL ||
    process.env.VITE_APP_URL ||
    '';
  if (!baseUrl) {
    throw new Error('BASE_URL or AI_CALLING_BASE_URL is required');
  }
  return baseUrl.replace(/\/$/, '');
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
    (body as Record<string, unknown>).uuid,
    (body as Record<string, unknown>).request_uuid,
    (body as Record<string, unknown>).call_uuid,
    (body as Record<string, unknown>).call_id,
  ];

  for (const v of candidates) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function markCallEnded(callSid: string, status: 'completed' | 'failed'): void {
  const context = callContexts.get(callSid);
  const endTime = new Date();

  if (context) {
    if (context.openaiSession) {
      context.openaiSession.close();
    }
    context.status = status;
    context.endTime = endTime;
    callContexts.delete(callSid);
  }

  recentlyEndedCalls.set(callSid, { endTime, status });
  openAIService.clearConversationContext(callSid);
}

async function generateVobizText(callSid: string, userText: string, context: AiCallContext | undefined): Promise<string> {
  const history = vobizChats.get(callSid) ?? [{ role: 'system', content: AI_PROMPTS.system }];

  if (context?.leadData && typeof context.leadData === 'object') {
    const lead = context.leadData as Record<string, unknown>;
    const leadSummary = `Lead: ${String(lead.full_name || lead.name || '').trim() || 'Unknown'}, Phone: ${String(lead.phone || '')}, Status: ${String(lead.status || '')}`;
    if (!history.some(m => m.role === 'system' && m.content.includes('Lead:'))) {
      history.push({ role: 'system', content: `Context:\n${leadSummary}` });
    }
  }

  history.push({ role: 'user', content: userText });

  const model = process.env.OPENAI_TEXT_MODEL || 'gpt-4o-mini';

  const resp = await openai.chat.completions.create({
    model,
    messages: history.map((m) => ({ role: m.role, content: m.content })),
    temperature: 0.4,
  });

  const text = resp.choices[0]?.message?.content?.trim() || '';
  history.push({ role: 'assistant', content: text || AI_PROMPTS.error });
  vobizChats.set(callSid, history.slice(-24));

  return text || AI_PROMPTS.error;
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
      let targetNumber = params.phoneNumber.trim();

      if (!targetNumber.startsWith('+')) {
        const digits = targetNumber.replace(/[^\d]/g, '');
        targetNumber = digits.length === 10 ? `+91${digits}` : `+${digits}`;
      }

      const baseUrl = process.env.AI_CALLING_BASE_URL || process.env.BASE_URL || process.env.VITE_APP_URL;

      if (!baseUrl) {
        throw new Error('AI_CALLING_BASE_URL (or BASE_URL) is required');
      }

      const cleanBaseUrl = baseUrl.replace(/\/$/, '');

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
          answer_url: `${cleanBaseUrl}/api/ai-calling/webhook/outbound`,
          hangup_url: `${cleanBaseUrl}/api/ai-calling/webhook/status`,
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

      const context: AiCallContext = {
        leadId: params.leadId ?? undefined,
        agentId: params.agentId,
        agentName: params.leadName?.trim() ? params.leadName.trim() : 'AI Agent',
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

  handleOutboundCall: async (body: { CallSid?: string; [key: string]: unknown }): Promise<string> => {
  const callSid = extractVobizCallSid(body);

  console.log("handle", callSid);

  const cleanBaseUrl = resolvePublicBaseUrl();

  const context = callSid ? callContexts.get(callSid) : undefined;

  console.log("📞 Vobiz Call Answered:", callSid);
  if (context) {
    context.status = 'answered';
  }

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

  const callSid = extractVobizCallSid(body);
  const cleanBaseUrl = resolvePublicBaseUrl();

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
  <GetInput type="speech" action="${cleanBaseUrl}/api/ai-calling/webhook" />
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

    context.leadData = context.leadData ?? crmData ?? context.leadData;
    void projectsData;

    const aiText = await generateVobizText(callSid, speechResult, context);

    // 🔊 TEXT → AUDIO
    const audioUrl = await openaiAudioService.generateAudio(
      aiText,
      callSid
    );

    return `
<Response>
  <Play>${audioUrl}</Play>
  <GetInput type="speech" action="${cleanBaseUrl}/api/ai-calling/webhook" />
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
        console.error('[AI Call] VOBIZ hangup request failed, closing locally:', error);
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
        } else if (allMembers.length > 0) {
          const fb = allMembers[0]!;
          agentNum = fb.agent_phone.replace(/\D/g, '');
          memberId = fb.member_id;
          console.log('[AI Call] CallerDesk member fallback selected', {
            memberId,
            agentNum,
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

    let leadData = matchedCtx.leadData;
    let projectsData: unknown[] = [];
    if (matchedCtx.leadId) {
      try {
        const crmData = await crmDataService.getLeadData(matchedCtx.leadId);
        leadData = typeof leadData === 'object' && leadData !== null
          ? { ...leadData as object, ...crmData as object }
          : crmData;
      } catch (err) {
        console.error('[AI Call] Error loading CRM data:', err);
      }
    }
    if (matchedCtx.organizationToken) {
      try {
        const rawProjects = await crmDataService.getProjectsData(matchedCtx.organizationToken);
        const enriched = await Promise.all(
          rawProjects.map(async (p) => {
            try {
              const stats = await crmDataService.getProjectInventoryStats(p.id as string);
              return { ...p, ...stats };
            } catch { return p; }
          })
        );
        projectsData = enriched;
      } catch (err) {
        console.error('[AI Call] Error loading projects data:', err);
      }
    }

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
        const leadRecord = leadData && typeof leadData === 'object' ? leadData as Record<string, unknown> : {};
        const resolvedLeadName = String(leadRecord.full_name || leadRecord.name || leadRecord.first_name || '').trim();
        const introPrompt = resolvedLeadName
          ? `Start the call with a short, natural introduction in Hindi or Hinglish. In the first response, clearly say that you are ${matchedCtx.agentName} from MaxPine Group, that you are calling regarding the lead's property enquiry or requirement, and then politely ask if you are speaking with ${resolvedLeadName} ji. Use feminine phrasing. After that, pause and wait for the lead's response.`
          : `Start the call with a short, natural introduction in Hindi or Hinglish. In the first response, clearly say that you are ${matchedCtx.agentName} from MaxPine Group and that you are calling regarding the lead's property enquiry or requirement. Then politely confirm you are speaking with the lead. Use feminine phrasing. After that, pause and wait for the lead's response.`;
        openaiSession.sendText(
          introPrompt
        );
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
      try {
        await openAIService.finalizeConversation(sipCallId, {
          leadId: ctx.leadId,
          agentId: ctx.agentId,
          agentName: ctx.agentName,
          organizationToken: ctx.organizationToken,
        });
      } catch (err) {
        console.error('[AI Call] Error finalizing conversation:', err);
      }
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

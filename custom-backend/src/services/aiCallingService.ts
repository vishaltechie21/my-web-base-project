/**
 * AI Calling Service -- CallerDesk SIP + OpenAI Realtime
 *
 * Orchestrates AI-powered outbound calls:
 * 1. Initiates call via CallerDesk click_to_call API (our SIP ext as agent)
 * 2. When CallerDesk calls our SIP extension, auto-answers via sipService
 * 3. Bridges RTP audio ↔ OpenAI Realtime API for speech-to-speech AI
 * 4. On call end, finalizes conversation and updates lead in CRM
 */

import axios from 'axios';
import { openAIRealtimeService, openAIService } from './openAIService.js';
import { crmDataService } from './crmDataService.js';
import {
  sipService,
  mulawBufferToLinear,
  linearBufferToMulaw,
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
/** If set, use this as the CallerDesk agent number (must be a user in CallerDesk User Management). Use SIP extension 8368682258 after adding it as a user, or an existing agent e.g. 7060610521 for testing. */
const CALLERDESK_AI_AGENT_NUMBER = process.env.CALLERDESK_AI_AGENT_NUMBER || '';

const EXOTEL_RATE = 8000;  // G.711 μ-law from Asterisk
const OPENAI_RATE = 24000; // OpenAI Realtime PCM16

// ---------------------------------------------------------------------------
// In-memory call context
// ---------------------------------------------------------------------------

interface AiCallContext {
  leadId: string | undefined;
  agentId: string;
  organizationToken: string;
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
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const aiCallingService = {
  /**
   * Initiate an AI-powered outbound call via CallerDesk.
   * Uses CallerDesk click_to_call with the SIP extension as the "agent".
   */
  initiateCall: async (params: InitiateCallParams): Promise<{
    success: boolean;
    callSid: string;
    message: string;
    error?: string;
  }> => {
    try {
      console.log('[AI Call] initiateCall requested', {
        orgToken: params.organizationToken ? '***' : 'missing',
        phone: params.phoneNumber ? '***' : 'missing',
        leadId: params.leadId ?? 'none',
      });

      let targetNumber = params.phoneNumber.replace(/[^\d]/g, '');
      if (targetNumber.length === 10) {
        // 10-digit Indian number
      } else if (targetNumber.startsWith('91') && targetNumber.length === 12) {
        targetNumber = targetNumber.substring(2);
      } else if (targetNumber.startsWith('+91')) {
        targetNumber = targetNumber.substring(3);
      }

      // Look up organization
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role, organization_token')
        .or(`organization_token.eq.${params.organizationToken},callerdesk_token.eq.${params.organizationToken}`)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error('[AI Call] Organization not found', { orgError: orgError?.message, token: params.organizationToken ? '***' : 'missing' });
        return { success: false, callSid: '', message: 'Organization not found', error: 'ORG_NOT_FOUND' };
      }

      // Get CallerDesk config for this org
      // For AI calling we prefer env-based config, but fall back to DB config.
      let apiKey = CALLERDESK_AI_API_KEY;
      let deskphone = CALLERDESK_AI_DESKPHONE;

      if (!apiKey || !deskphone) {
        console.log('[AI Call] No env credentials, falling back to Supabase config for org', organization.id);
        const config = await CallerDeskService.getOrganizationConfig(organization.id);
        if (!config || !config.api_key) {
          console.error('[AI Call] CONFIG_NOT_FOUND: No CallerDesk config in DB and CALLERDESK_AI_API_KEY/CALLERDESK_AI_DESKPHONE not set in env');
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
        console.error('[AI Call] NO_DESKPHONE: deskphone missing');
        return {
          success: false,
          callSid: '',
          message: 'CallerDesk virtual number (deskphone) not configured',
          error: 'NO_DESKPHONE',
        };
      }

      const sipExtRaw = SIP_USERNAME;
      if (!sipExtRaw) {
        console.error('[AI Call] NO_SIP_EXT: SIP_USERNAME not set');
        return { success: false, callSid: '', message: 'SIP extension not configured (SIP_USERNAME)', error: 'NO_SIP_EXT' };
      }
      // SIP username has a leading 0 (e.g. 08368682258), but CallerDesk REST API
      // expects the 10-digit mobile number without the 0 prefix.
      const sipExt = sipExtRaw.replace(/^0+/, '');

      // Optional override: use a CallerDesk-registered agent number (e.g. vishal 7060610521, or 8368682258 after adding AI Bot in User Management)
      const envAgent = (CALLERDESK_AI_AGENT_NUMBER || '').replace(/\D/g, '').replace(/^91/, '').replace(/^0+/, '').slice(-10);

      // Store call context with a temporary ref before we get the actual SIP Call-ID
      const callRef = `ai-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      const context: AiCallContext = {
        leadId: params.leadId ?? undefined,
        agentId: params.agentId,
        organizationToken: params.organizationToken,
        leadData: params.leadData ?? undefined,
        startTime: new Date(),
        status: 'initiated',
        endTime: undefined,
        sipCallId: undefined,
        openaiSession: undefined,
      };
      callContexts.set(callRef, context);

      const baseUrl = CallerDeskService.getBaseUrl();
      // Normalize to 10 digits for logic; CallerDesk API expects 11-digit with leading 0 (e.g. 08069069457)
      let deskphone10 = deskphone.replace(/\D/g, '').replace(/^91/, '').replace(/^0+/, '');
      if (deskphone10.length > 10) deskphone10 = deskphone10.slice(-10);
      const deskphoneForApi = deskphone10.length === 10 ? `0${deskphone10}` : deskphone10;

      // Step 1: Discover CallerDesk members via group list API
      let agentNum = sipExt;
      let memberId = '';

      try {
        const groupsUrl = `${baseUrl}/getgrouplist_v2?authcode=${encodeURIComponent(apiKey)}`;
        const groupsResp = await axios.get(groupsUrl);
        const groupsData = groupsResp.data;
        const groups: Array<{ group_id?: string; group_name?: string }> =
          (groupsData?.type === 'success' && Array.isArray(groupsData.data)) ? groupsData.data : [];
        console.log(`[AI Call] CallerDesk groups (${groups.length}):`, JSON.stringify(groups.map(g => ({ id: g.group_id, name: g.group_name }))));

        // Iterate groups to find all members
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

        console.log(`[AI Call] All CallerDesk members (${allMembers.length}):`, JSON.stringify(allMembers));

        // Try to match by phone number
        const normalizedSip = sipExt.replace(/^0+/, '');
        const match = allMembers.find(m => {
          const mp = (m.agent_phone ?? '').replace(/\D/g, '').replace(/^91/, '').replace(/^0+/, '');
          return mp === normalizedSip;
        });

        if (match) {
          agentNum = match.agent_phone.replace(/\D/g, '');
          memberId = match.member_id;
          console.log(`[AI Call] Matched member: id=${memberId}, phone=${agentNum}, name=${match.member_name}`);
        } else if (allMembers.length > 0) {
          const fb = allMembers[0]!;
          agentNum = fb.agent_phone.replace(/\D/g, '');
          memberId = fb.member_id;
          console.warn(`[AI Call] SIP ext not found in members. Using first member: id=${memberId}, phone=${agentNum}, name=${fb.member_name}`);
        } else {
          console.warn('[AI Call] No members found in any CallerDesk group. Proceeding with SIP ext as-is.');
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('[AI Call] Failed to fetch CallerDesk groups/members:', msg);
      }

      // Override with env if set (use a number that exists in CallerDesk User Management)
      if (envAgent) {
        agentNum = envAgent;
        memberId = ''; // v4 needs member_id from group; with env override we use v2
        console.log('[AI Call] Using CALLERDESK_AI_AGENT_NUMBER from env:', agentNum);
      }

      // Step 2: Set agent to "Login" status (try 10-digit then 11-digit with leading 0, or vice versa)
      const otherVariant = agentNum.length === 10 ? `0${agentNum}` : agentNum.replace(/^0+/, '');
      const toTry = otherVariant !== agentNum ? [agentNum, otherVariant] : [agentNum];
      let statusOk = false;
      for (const variant of toTry) {
        const statusUrl = `${baseUrl}/update-working-status-v2?authcode=${encodeURIComponent(apiKey)}&member_name=AI-Bot&member_num=${encodeURIComponent(variant)}&direction=IVR&working_status=${encodeURIComponent('Login')}`;
        console.log(`[AI Call] Step 2 - Setting agent status to Login for ${variant}`);
        try {
          const statusResp = await axios.get(statusUrl);
          const statusData = statusResp.data;
          console.log('[AI Call] Agent status response:', JSON.stringify(statusData));
          if (statusData?.type === 'success') {
            statusOk = true;
            agentNum = variant;
            break;
          }
        } catch { /* try next */ }
      }
      if (!statusOk) console.warn('[AI Call] Agent status update did not succeed. Continuing with click_to_call.');

      // Step 3: Call CallerDesk click_to_call (prefer v4 with member_id, fallback to v2). deskphone must be 11-digit with leading 0 (e.g. 08069069457).
      let callUrl: string;
      if (memberId) {
        callUrl = `${baseUrl}/click_to_call_v4?authcode=${encodeURIComponent(apiKey)}&calling_party_b=${encodeURIComponent(targetNumber)}&deskphone=${encodeURIComponent(deskphoneForApi)}&call_from_did=1&member_id=${encodeURIComponent(memberId)}`;
      } else {
        callUrl = `${baseUrl}/click_to_call_v2?authcode=${encodeURIComponent(apiKey)}&calling_party_a=${encodeURIComponent(agentNum)}&calling_party_b=${encodeURIComponent(targetNumber)}&deskphone=${encodeURIComponent(deskphoneForApi)}&call_from_did=1`;
      }

      console.log(
        `[AI Call] Step 3 - Initiating call: agent=${agentNum}, memberId=${memberId || 'N/A'}, target=${targetNumber}, deskphone=${deskphoneForApi}, api=${memberId ? 'v4' : 'v2'}`,
      );

      const response = await axios.get(callUrl);
      const data = response.data;

      if (data?.type !== 'success') {
        callContexts.delete(callRef);
        const errMsg = data?.message || data?.error || 'CallerDesk API returned non-success';
        console.error('[AI Call] CallerDesk API error:', errMsg);
        return { success: false, callSid: '', message: errMsg, error: 'CALLERDESK_ERROR' };
      }

      const apiCallId = data.call_id || data.id || data.CallId || callRef;
      console.log(`[AI Call] CallerDesk call initiated, call_id=${apiCallId}, ref=${callRef}`);

      return {
        success: true,
        callSid: callRef,
        message: 'AI call initiated via CallerDesk. Waiting for SIP connection...',
      };
    } catch (error: unknown) {
      const axiosErr = error as { response?: { status?: number; data?: unknown }; message?: string };
      if (axiosErr.response) {
        console.error('[AI Call] CallerDesk API error:', axiosErr.response.status, JSON.stringify(axiosErr.response.data).substring(0, 500));
      } else {
        console.error('[AI Call] Error initiating call:', error);
      }
      return {
        success: false,
        callSid: '',
        message: error instanceof Error ? error.message : 'Failed to initiate AI call',
      };
    }
  },

  /**
   * Handle incoming SIP call from CallerDesk Asterisk.
   * Called by sipService when it receives an INVITE and auto-answers.
   * Bridges the RTP audio with OpenAI Realtime API.
   */
  handleSipCall: async (sipSession: SipCallSession): Promise<void> => {
    const sipCallId = sipSession.callId;
    console.log(`[AI Call] SIP call connected: ${sipCallId.substring(0, 20)}...`);

    // Try to find a pending call context.
    // The SIP INVITE comes from CallerDesk after click_to_call. We match by
    // recency -- pick the most recent un-matched call context.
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
      console.warn('[AI Call] No pending call context found for SIP call. Creating a default context.');
      matchedRef = `sip-${Date.now()}`;
      matchedCtx = {
        leadId: undefined,
        agentId: 'Shalini-ai-agent',
        organizationToken: '',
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

    // Load CRM data if we have a leadId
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
        projectsData = await crmDataService.getProjectsData(matchedCtx.organizationToken);
      } catch (err) {
        console.error('[AI Call] Error loading projects data:', err);
      }
    }

    // Open OpenAI Realtime session
    const openaiSession = openAIRealtimeService.createSession(
      sipCallId,
      {
        leadId: matchedCtx.leadId,
        leadData,
        projectsData,
        organizationToken: matchedCtx.organizationToken,
      },
      // onAudioDelta: OpenAI sends base64 PCM16 24kHz audio
      (base64Audio: string) => {
        try {
          const pcm24 = Buffer.from(base64Audio, 'base64');
          const pcm8 = resamplePcm16(pcm24, OPENAI_RATE, EXOTEL_RATE);
          const mulaw = linearBufferToMulaw(pcm8);
          sipService.sendAudio(sipCallId, mulaw);
        } catch (err) {
          console.error('[AI Call] Error sending audio to SIP:', err);
        }
      },
      // onSessionReady: send greeting once OpenAI session is configured
      () => {
        console.log(`[AI Call] OpenAI session ready for ${sipCallId.substring(0, 16)}`);
        openaiSession.sendText(
          'Start the phone call with a short, friendly greeting in Hindi/English mix. Ask if they can hear you clearly and confirm their name before discussing requirements.'
        );
      }
    );

    matchedCtx.openaiSession = openaiSession;

    // Register audio handler: SIP RTP → OpenAI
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

  /**
   * Handle SIP call end (BYE or CANCEL).
   */
  handleSipCallEnd: async (sipCallId: string): Promise<void> => {
    console.log(`[AI Call] SIP call ended: ${sipCallId.substring(0, 20)}...`);

    const ref = sipCallIdToRef.get(sipCallId);
    const ctx = ref ? callContexts.get(ref) : undefined;

    if (ctx?.openaiSession) {
      ctx.openaiSession.close();
    }

    // Finalize conversation
    if (ctx) {
      try {
        await openAIService.finalizeConversation(sipCallId, {
          leadId: ctx.leadId,
          agentId: ctx.agentId,
          organizationToken: ctx.organizationToken,
        });
      } catch (err) {
        console.error('[AI Call] Error finalizing conversation:', err);
      }
    }

    // Cleanup
    if (ref) {
      recentlyEndedCalls.set(ref, { endTime: new Date(), status: 'completed' });
      callContexts.delete(ref);
      sipCallIdToRef.delete(sipCallId);
    }
    openAIService.clearConversationContext(sipCallId);
  },

  /**
   * Get status of a call by reference ID
   */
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
};

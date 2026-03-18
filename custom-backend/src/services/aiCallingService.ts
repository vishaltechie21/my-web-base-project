import axios from 'axios';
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
const OPENAI_RATE = 24000;

interface AiCallContext {
  leadId: string | undefined;
  agentId: string;
  agentName: string;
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
const hangupInProgress = new Set<string>();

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
      let targetNumber = params.phoneNumber.replace(/[^\d]/g, '');
      if (targetNumber.length === 10) {
        // 10-digit Indian number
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
        } else if (allMembers.length > 0) {
          const fb = allMembers[0]!;
          agentNum = fb.agent_phone.replace(/\D/g, '');
          memberId = fb.member_id;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('[AI Call] Failed to fetch CallerDesk members:', msg);
      }

      if (envAgent) {
        agentNum = envAgent;
        memberId = '';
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
      } else {
        callUrl = `${baseUrl}/click_to_call_v2?authcode=${encodeURIComponent(apiKey)}&calling_party_a=${encodeURIComponent(agentNum)}&calling_party_b=${encodeURIComponent(targetNumber)}&deskphone=${encodeURIComponent(deskphoneForApi)}&call_from_did=1`;
      }

      const response = await axios.get(callUrl);
      const data = response.data;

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
      recentlyEndedCalls.set(ref, { endTime: new Date(), status: 'completed' });
      callContexts.delete(ref);
      sipCallIdToRef.delete(sipCallId);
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

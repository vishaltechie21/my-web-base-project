// Tata Tele Smartflo Service
// This service handles API calls and webhook processing for Tata Tele Smartflo integration

import { supabase } from '../config/database.js';
import {
  TataTeleConfig,
  TataTeleWebhookPayload,
  CallInitiationRequest,
  CallInitiationResponse,
  CallLog,
  AgentAvailability,
  CallRoutingResponse
} from '../types/tataTele.js';
import { DuplicateLeadService } from './duplicateLeadService.js';
import { AssignmentService } from './assignmentService.js';
import { LeadValidator } from '../utils/leadUtils.js';
import { CrmUserProfile } from '../types/user.js';

const TATA_TELE_IST_OFFSET = '+05:30';

const normalizeTataTimestampToIso = (rawTimestamp?: string | null): string | null => {
  if (!rawTimestamp) {
    return null;
  }

  const trimmed = rawTimestamp.trim();

  // If Tata Tele already includes an explicit timezone (Z or +hh:mm / -hh:mm),
  // we can trust the string and convert directly.
  const hasTimezone =
    /[zZ]$/.test(trimmed) ||
    /[+-]\d{2}:\d{2}$/.test(trimmed) ||
    /[+-]\d{4}$/.test(trimmed);

  const base = trimmed.replace(' ', 'T');

  if (hasTimezone) {
    return new Date(base).toISOString();
  }

  // Common case: Tata Tele sends local IST without offset, e.g. "2025-12-03 16:49:00".
  // Treat it explicitly as IST to avoid double-shifting when converting to UTC.
  const istString = `${base}${TATA_TELE_IST_OFFSET}`;
  return new Date(istString).toISOString();
};

export interface TimelineEventPayload {
  lead_id: string;
  event_type: 'call' | 'email' | 'meeting' | 'status_change' | 'task' | 'document' | 'assignment';
  event_subtype: 'inbound_call' | 'outbound_call' | 'email_sent' | 'email_received' | 'meeting_scheduled' | 'meeting_completed' | 'status_updated' | 'task_created' | 'task_completed' | 'document_uploaded' | 'lead_assigned' | 'lead_reassigned';
  title: string;
  description?: string;
  metadata?: Record<string, unknown>;
  outcome?: 'successful' | 'unsuccessful' | 'no_answer' | 'busy' | 'voicemail' | 'callback_requested' | 'not_interested' | 'interested' | 'follow_up_required';
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  is_private?: boolean;
  duration?: number | null;
  event_date?: string;
  created_at?: string;
  updated_at?: string;
  agent_id: string;
  organization_id: string;
}

export class TataTeleService {
  /** Map of callId -> timeout handle */
  private static cleanupTimers: Map<string, NodeJS.Timeout> = new Map();

  /** Socket.IO instance for real-time events */
  private static io: { emit: (event: string, ...args: unknown[]) => void } | null = null;

  /**
   * Set Socket.IO instance for emitting real-time events
   */
  static setSocketIO(socketIO: unknown): void {
    this.io = (socketIO as { emit: (event: string, ...args: unknown[]) => void }) || null;
    console.log('✅ Socket.IO instance set for TataTeleService');
  }

  /**
   * Schedule an automatic clear of current_call_id if no webhook arrives.
   * Cleared after 10 minutes by default.
   */
  private static scheduleAutoClear(callId: string, agentId: string, delayMs = 2 * 60 * 1000): void {
    // Avoid duplicate timers
    if (this.cleanupTimers.has(callId)) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        await supabase
          .from('users')
          .update({ current_call_id: null })
          .eq('id', agentId)
          .eq('current_call_id', callId);
        console.log(`🧹 [TataTeleService] Auto-cleared current_call_id for agent ${agentId} (call ${callId}) after timeout`);
      } catch (err) {
        console.error('💥 [TataTeleService] Failed to auto-clear call after timeout:', err);
      } finally {
        this.clearAutoClearTimer(callId);
      }
    }, delayMs);
    this.cleanupTimers.set(callId, timer);
  }

  private static clearAutoClearTimer(callId: string): void {
    const timer = this.cleanupTimers.get(callId);
    if (timer) {
      clearTimeout(timer);
      this.cleanupTimers.delete(callId);
    }
  }


  /**
   * Get Tata Tele configuration for an organization
   */
  static async getOrganizationConfig(organizationId: string): Promise<TataTeleConfig | null> {
    try {
      const { data, error } = await supabase
        .from('organization_tata_tele_config')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .eq('calling_platform', 'tata_tele')
        .single();

      if (error) {
        console.error('Error fetching Tata Tele config:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Error in getOrganizationConfig:', error);
      return null;
    }
  }

  /**
   * Get available agents for call routing
   */
  static async getAvailableAgents(organizationId: string): Promise<AgentAvailability[]> {
    try {
      console.log(`🔍 [TataTeleService] Fetching agents for organization_id: ${organizationId}`);

      // First, get agents with current_call_id set
      const { data: busyAgents, error: busyError } = await supabase
        .from('users')
        .select('id, name, current_call_id')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .not('current_call_id', 'is', null);

      if (!busyError && busyAgents && busyAgents.length > 0) {
        console.log(`🔍 [TataTeleService] Found ${busyAgents.length} busy agents with current_call_id set:`);
        busyAgents.forEach(a => console.log(`   - Agent ${a.name} (${a.id}): call_id = ${a.current_call_id}`));

        // Check if these calls are actually completed/ended
        for (const agent of busyAgents) {
          const { data: callLog, error: logError } = await supabase
            .from('call_logs')
            .select('call_status, call_end_time, created_at')
            .eq('smartflo_call_id', agent.current_call_id)
            .single();

          console.log(`🔍 [TataTeleService] Checking call ${agent.current_call_id} for agent ${agent.name}:`, {
            found: !!callLog,
            status: callLog?.call_status,
            endTime: callLog?.call_end_time,
            createdAt: callLog?.created_at,
            error: logError?.message
          });

          // Auto-clear conditions:
          // 1. Call log doesn't exist
          // 2. Call has ended (completed/failed/busy/no_answer/missed)
          // 3. Call has end_stamp (means webhook sent end event)
          // 4. Call is older than 15 seconds AND still in 'initiated' status
          // 5. Call is older than 30 seconds regardless of status
          const hasEnded = callLog && callLog.call_status &&
            ['completed', 'failed', 'busy', 'no_answer', 'missed'].includes(callLog.call_status);

          const hasEndTime = callLog && callLog.call_end_time;

          const callAge = callLog && callLog.created_at
            ? Date.now() - new Date(callLog.created_at).getTime()
            : 0;
          const isInitiatedAndOld = callLog?.call_status === 'initiated' && callAge > 15 * 1000;
          const isOld = callAge > 30 * 1000 || isInitiatedAndOld; // 30 seconds max, or 15 seconds if still initiated

          const shouldClear = !callLog || hasEnded || hasEndTime || isOld;

          console.log(`🔍 [TataTeleService] Agent ${agent.name} clear decision:`, {
            noCallLog: !callLog,
            hasEnded,
            hasEndTime,
            isInitiatedAndOld,
            isOld,
            callAgeSeconds: Math.round(callAge / 1000),
            shouldClear
          });

          if (shouldClear) {
            console.log(`🧹 [TataTeleService] AUTO-CLEARING stale current_call_id for agent ${agent.name} (${agent.id}): ${agent.current_call_id}`);
            const { error: clearError } = await supabase
              .from('users')
              .update({ current_call_id: null })
              .eq('id', agent.id);

            if (clearError) {
              console.error(`❌ [TataTeleService] Failed to clear agent ${agent.name}:`, clearError);
            } else {
              console.log(`✅ [TataTeleService] Successfully cleared agent ${agent.name}`);
            }
          } else {
            console.log(`⏳ [TataTeleService] Agent ${agent.name} still on active call (${Math.round(callAge / 1000)}s old)`);
          }
        }
      } else {
        console.log(`✅ [TataTeleService] No busy agents found`);
      }

      // Now fetch available agents
      const { data, error } = await supabase
        .from('users')
        .select('id, name, phone, is_available_for_calls, last_seen, current_call_id, organization_id')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .eq('is_available_for_calls', true)
        .is('current_call_id', null)
        .order('last_seen', { ascending: false });

      if (error) {
        console.error('❌ Error fetching available agents:', error);
        return [];
      }

      console.log(`📊 [TataTeleService] Found ${data?.length || 0} available agents`);
      if (data && data.length > 0) {
        console.log(`📋 [TataTeleService] Agents:`, data.map(a => ({ id: a.id, name: a.name, phone: a.phone, org: a.organization_id })));
      }

      return data?.map(agent => ({
        agent_id: agent.id,
        agent_name: agent.name,
        agent_phone: agent.phone,
        is_available: agent.is_available_for_calls,
        last_seen: agent.last_seen,
        current_call_id: agent.current_call_id
      })) || [];
    } catch (error) {
      console.error('💥 Error in getAvailableAgents:', error);
      return [];
    }
  }

  /**
   * Assign call to an available agent
   */
  static async assignCallToAgent(organizationId: string, callId: string): Promise<CallRoutingResponse> {
    try {
      const availableAgents = await this.getAvailableAgents(organizationId);

      if (availableAgents.length === 0) {
        return {
          success: false,
          agentId: null,
          agentName: null,
          agentNumber: null,
          message: 'No available agents found',
          error: 'NO_AVAILABLE_AGENTS'
        };
      }

      // Get the most recently active agent
      const selectedAgent = availableAgents[0];

      if (!selectedAgent) {
        return {
          success: false,
          agentId: null,
          agentName: null,
          agentNumber: null,
          message: 'No available agents found',
          error: 'NO_AVAILABLE_AGENTS'
        };
      }

      // Update agent's current call
      const { error: updateError } = await supabase
        .from('users')
        .update({
          current_call_id: callId,
          last_seen: new Date().toISOString()
        })
        .eq('id', selectedAgent.agent_id);

      if (!updateError) {
        // schedule fallback clear in case webhook missing
        this.scheduleAutoClear(callId, selectedAgent.agent_id);
      }

      if (updateError) {
        console.error('Error updating agent call assignment:', updateError);
        return {
          success: false,
          agentId: null,
          agentName: null,
          agentNumber: null,
          message: 'Failed to assign call to agent',
          error: 'AGENT_UPDATE_FAILED'
        };
      }

      // Get agent details
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('name, phone')
        .eq('id', selectedAgent.agent_id)
        .single();

      if (agentError) {
        console.error('Error fetching agent details:', agentError);
        return {
          success: false,
          agentId: null,
          agentName: null,
          agentNumber: null,
          message: 'Failed to get agent details',
          error: 'AGENT_DETAILS_FAILED'
        };
      }

      return {
        success: true,
        agentId: selectedAgent.agent_id,
        agentName: agentData.name,
        agentNumber: agentData.phone,
        message: 'Call assigned successfully'
      };
    } catch (error) {
      console.error('Error in assignCallToAgent:', error);
      return {
        success: false,
        agentId: null,
        agentName: null,
        agentNumber: null,
        message: 'Internal server error',
        error: 'INTERNAL_ERROR'
      };
    }
  }

  /**
   * Initiate outbound call using Tata Tele Click to Call API
   */
  static async initiateOutboundCall(request: CallInitiationRequest): Promise<CallInitiationResponse> {
    try {
      console.log('🚀 [TataTeleService] initiateOutboundCall called with:', {
        organizationToken: request.organizationToken,
        phoneNumber: request.phoneNumber,
        agentId: request.agentId,
        leadId: request.leadId,
        campaignId: request.campaignId,
        campaignName: request.campaignName
      });

      // Get organization by token
      console.log('🔍 [TataTeleService] Looking up organization by token:', request.organizationToken);
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', request.organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error('❌ [TataTeleService] Organization not found:', orgError);
        return {
          success: false,
          callId: '',
          message: 'Organization not found',
          error: 'ORGANIZATION_NOT_FOUND'
        };
      }

      console.log('✅ [TataTeleService] Found organization:', organization);

      // Get Tata Tele configuration
      console.log('🔍 [TataTeleService] Fetching Tata Tele config for organization:', organization.id);
      const config = await this.getOrganizationConfig(organization.id);
      if (!config) {
        console.error('❌ [TataTeleService] Tata Tele configuration not found');
        return {
          success: false,
          callId: '',
          message: 'Tata Tele configuration not found',
          error: 'CONFIG_NOT_FOUND'
        };
      }

      console.log('✅ [TataTeleService] Found Tata Tele config:', {
        smartflo_api_key: config.smartflo_api_key?.substring(0, 20) + '...',
        smartflo_account_id: config.smartflo_account_id,
        smartflo_phone_number: config.smartflo_phone_number,
        is_active: config.is_active
      });

      // Get agent details
      console.log('🔍 [TataTeleService] Fetching agent details:', request.agentId);
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('id, name, phone, is_available_for_calls, current_call_id, employee_id')
        .eq('id', request.agentId)
        .single();

      if (agentError || !agentData) {
        console.error('❌ [TataTeleService] Agent not found:', agentError);
        return {
          success: false,
          callId: '',
          message: 'Agent not found',
          error: 'AGENT_NOT_FOUND'
        };
      }

      console.log('✅ [TataTeleService] Found agent:', {
        id: agentData.id,
        name: agentData.name,
        phone: agentData.phone,
        is_available_for_calls: agentData.is_available_for_calls,
        current_call_id: agentData.current_call_id
      });

      // Check if agent is available
      if (!agentData.is_available_for_calls) {
        console.error('❌ [TataTeleService] Agent is_available_for_calls is false');
        return {
          success: false,
          callId: '',
          message: 'Agent is not available for calls',
          error: 'AGENT_NOT_AVAILABLE'
        };
      }

      // If agent has a current_call_id, check if that call is actually still active
      if (agentData.current_call_id) {
        console.log(`🔍 [TataTeleService] Agent has current_call_id: ${agentData.current_call_id}, checking if call is still active...`);

        const { data: existingCall } = await supabase
          .from('call_logs')
          .select('call_status, call_end_time, created_at')
          .eq('smartflo_call_id', agentData.current_call_id)
          .single();

        const callAge = existingCall?.created_at
          ? Date.now() - new Date(existingCall.created_at).getTime()
          : Infinity;

        // Auto-clear conditions for stale calls:
        // 1. Call log doesn't exist (orphaned call_id)
        // 2. Call has ended status
        // 3. Call has end_time set
        // 4. Call is older than 15 seconds AND still in 'initiated' status (webhook likely missed)
        // 5. Call is older than 30 seconds regardless of status
        const hasEnded = existingCall && existingCall.call_status &&
          ['completed', 'failed', 'busy', 'no_answer', 'missed'].includes(existingCall.call_status);
        const hasEndTime = existingCall && existingCall.call_end_time;
        const isInitiatedAndOld = existingCall?.call_status === 'initiated' && callAge > 15 * 1000; // 15 seconds for initiated calls
        const isStale = callAge > 30 * 1000 || isInitiatedAndOld; // 30 seconds max, or 15 seconds if still initiated

        console.log(`🔍 [TataTeleService] Call check result:`, {
          found: !!existingCall,
          status: existingCall?.call_status,
          endTime: existingCall?.call_end_time,
          ageSeconds: Math.round(callAge / 1000),
          hasEnded,
          hasEndTime,
          isInitiatedAndOld,
          isStale
        });

        if (!existingCall || hasEnded || hasEndTime || isStale) {
          // Clear the stale current_call_id and allow the new call
          console.log(`🧹 [TataTeleService] Clearing stale current_call_id for agent ${agentData.name} (was: ${agentData.current_call_id})`);
          await supabase
            .from('users')
            .update({ current_call_id: null })
            .eq('id', agentData.id);

          // Also update the call log if it exists and is still "initiated"
          if (existingCall && existingCall.call_status === 'initiated') {
            console.log(`🔄 [TataTeleService] Marking orphaned call as 'no_answer'`);
            await supabase
              .from('call_logs')
              .update({
                call_status: 'no_answer',
                call_end_time: new Date().toISOString()
              })
              .eq('smartflo_call_id', agentData.current_call_id);
          }
        } else {
          // Call is genuinely still in progress
          console.error('❌ [TataTeleService] Agent is on an active call:', {
            current_call_id: agentData.current_call_id,
            call_status: existingCall?.call_status,
            ageSeconds: Math.round(callAge / 1000)
          });
          return {
            success: false,
            callId: '',
            message: 'Agent is currently on another call. Please wait for the call to complete.',
            error: 'AGENT_ON_CALL'
          };
        }
      }

      // Generate temporary internal call ID (will be replaced if Tata Tele returns official UUID)
      let callId = `tt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      console.log('🆔 [TataTeleService] Generated temporary call ID:', callId);

      // Prepare Tata Tele Click-to-Call request (JSON)
      // Public API, JSON, Agent Mobile Only, Async=1
      console.log('📡 [TataTeleService] Preparing Public API Click-to-Call request (JSON)...');

      // Strict agent-first behavior via public API
      const tataTeleUrl = 'https://api-smartflo.tatateleservices.com/v1/click_to_call';

      console.log('🌐 [TataTeleService] Making request to:', tataTeleUrl);

      const tataTeleRequest = {
        agent_number: agentData.phone,
        destination_number: request.phoneNumber,
        caller_id: config.smartflo_phone_number,
        async: 1
      };

      console.log('📦 [TataTeleService] Request Body:', tataTeleRequest);

      const response = await fetch(tataTeleUrl, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'content-type': 'application/json',
          'Authorization': `Bearer ${config.smartflo_api_key}`
        },
        body: JSON.stringify(tataTeleRequest)
      });

      console.log('📥 [TataTeleService] Received response from Tata Tele:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      });
      const responseBody = await response.text();
      let responseData;

      if (!response.ok) {
        let errorMessage = 'Unknown error';
        try {
          responseData = JSON.parse(responseBody);
          console.error('❌ [TataTeleService] Tata Tele API error:', responseData);
          errorMessage = responseData.message || responseData.error || JSON.stringify(responseData);
        } catch {
          console.error('❌ [TataTeleService] Tata Tele API error (non-JSON):', responseBody);
          errorMessage = responseBody || `HTTP ${response.status} ${response.statusText}`;
        }
        return {
          success: false,
          callId: '',
          message: `Tata Tele API error: ${errorMessage}`,
          error: 'TATA_TELE_API_ERROR'
        };
      }

      try {
        responseData = JSON.parse(responseBody);
      } catch {
        console.error('❌ [TataTeleService] Failed to parse success response:', responseBody);
        return {
          success: false,
          callId: '',
          message: 'Tata Tele API returned invalid response',
          error: 'INVALID_RESPONSE'
        };
      }
      console.log('✅ [TataTeleService] Tata Tele API success response:', responseData);

      // Prefer official call UUID from Tata Tele if provided
      const smartfloOfficialId =
        (responseData?.data && (responseData.data.uuid || responseData.data.call_id || responseData.data.ref_id)) ||
        responseData?.uuid ||
        responseData?.call_id ||
        responseData?.ref_id ||
        null;

      if (smartfloOfficialId) {
        console.log('🔗 [TataTeleService] Using Tata Tele call identifier (uuid/ref_id):', smartfloOfficialId);
        callId = smartfloOfficialId; // Override temporary ID with official ID
      } else {
        console.warn('⚠️ [TataTeleService] Tata Tele response did not include uuid/ref_id. Falling back to temporary ID:', callId);
      }

      // Update agent's current call
      console.log('👤 [TataTeleService] Updating agent current call:', agentData.id);
      await supabase
        .from('users')
        .update({
          current_call_id: callId,
          last_seen: new Date().toISOString()
        })
        .eq('id', request.agentId);

      // Schedule fallback auto-clear in 10 minutes in case no webhook arrives
      this.scheduleAutoClear(callId, request.agentId);

      // Create call log entry
      console.log('📝 [TataTeleService] Creating call log entry');
      const { data: callLog, error: callLogError } = await supabase
        .from('call_logs')
        .insert({
          organization_id: organization.id,
          lead_id: request.leadId || null,
          agent_id: request.agentId,
          smartflo_call_id: callId,
          call_type: 'outbound',
          caller_number: config.smartflo_phone_number,
          called_number: request.phoneNumber,
          call_status: 'initiated',
          call_start_time: new Date().toISOString(),
          call_duration: 0
        })
        .select()
        .single();

      if (callLogError) {
        console.error('❌ [TataTeleService] Failed to create call log:', callLogError);
      } else {
        console.log('✅ [TataTeleService] Created call log:', callLog);
      }

      console.log('🎉 [TataTeleService] Call initiated successfully!');
      return {
        success: true,
        callId: callId,
        message: 'Call initiated successfully'
      };
    } catch (error) {
      console.error('💥 [TataTeleService] Error in initiateOutboundCall:', error);
      return {
        success: false,
        callId: '',
        message: 'Internal server error',
        error: 'INTERNAL_ERROR'
      };
    }
  }

  /**
   * Process incoming webhook from Tata Tele
   */
  static async processWebhook(payload: TataTeleWebhookPayload, organizationId: string): Promise<void> {
    try {
      console.log('📞 Processing Tata Tele webhook for organization:', organizationId);
      console.log('📊 Call data:', JSON.stringify(payload, null, 2));

      // Determine call type
      // Handle different direction formats from Tata Tele
      let callType: 'inbound' | 'outbound' = 'outbound';

      if (payload.direction) {
        const directionLower = payload.direction.toLowerCase();
        if (directionLower.includes('inbound') || directionLower === 'inbound') {
          callType = 'inbound';
        } else if (directionLower.includes('outbound') || directionLower.includes('dialer') || directionLower === 'outbound') {
          callType = 'outbound';
        }
      } else {
        // If direction is missing, try to detect from payload structure
        // Inbound calls typically don't have "Dialer" in direction field
        const payloadStr = JSON.stringify(payload).toLowerCase();
        if (!payloadStr.includes('dialer') && !payloadStr.includes('outbound')) {
          callType = 'inbound';
          console.log('📞 Auto-detected call type as inbound (no direction field)');
        }
      }

      // --- UNIFIED PAYLOAD PARSING & FILTER LOGIC ---
      const payloadRecord = payload as unknown as Record<string, unknown>;
      const customerNumberWithPrefix = (payloadRecord.customer_number_with_prefix ||
        payloadRecord['customer_no_with_prefix '] ||
        null) as string | null;
      const callerIdentifier = (payloadRecord.caller_id_number || customerNumberWithPrefix || null) as string | null;
      const destIdentifier = (payload.call_to_number || null) as string | null;

      // Ignore internal extensions as "Lead/Customer"
      const leadPhone = (callType === 'inbound') ? callerIdentifier : destIdentifier;
      if (leadPhone && String(leadPhone).replace(/\D/g, '').length < 10) {
        console.log(`🚫 [TataTeleService] Ignoring webhook: Lead number ${leadPhone} appears to be an internal extension.`);
        return;
      }



      // Determine call status
      let callStatus: CallLog['call_status'] = 'initiated';
      const callIdentifier = (payloadRecord.uuid ?? payloadRecord.call_id ?? payloadRecord.ref_id ?? null) as string | null;

      console.log('🔍 [Webhook] Processing call identifier:', callIdentifier);
      console.log('🔍 [Webhook] Call type:', callType);
      console.log('🔍 [Webhook] Raw call_status:', payload.call_status);
      console.log('🔍 [Webhook] Raw hangup_cause:', payload.hangup_cause);
      console.log('🔍 [Webhook] Raw call_connected:', payload.call_connected);

      // Map Tata Tele fields to our internal statuses
      // Handle various call_status values from Tata Tele
      const callStatusLower = (payload.call_status || '').toLowerCase();
      const hangupCauseLower = (payload.hangup_cause || '').toLowerCase();

      if (callStatusLower === 'answered' || payload.call_connected === true) {
        callStatus = 'answered';
      } else if (callStatusLower === 'completed' || callStatusLower === 'hangup' || callStatusLower === 'normal_clearing') {
        // Smartflo sends call_status="hangup" or "NORMAL_CLEARING" for normal hang-ups
        callStatus = 'completed';
      } else if (hangupCauseLower === 'no_answer' || hangupCauseLower === 'originator_cancel') {
        callStatus = 'no_answer';
      } else if (hangupCauseLower === 'busy' || hangupCauseLower === 'user_busy') {
        callStatus = 'busy';
      } else if (hangupCauseLower === 'call_rejected' || hangupCauseLower === 'user_not_registered') {
        callStatus = 'failed';
      } else if (callStatusLower === 'missed' || hangupCauseLower === 'missed') {
        callStatus = 'missed';
      } else if (callStatusLower === 'ringing') {
        callStatus = 'ringing';
      }

      // If call_connected is explicitly true but status not set, mark as answered
      if (payload.call_connected === true && callStatus === 'initiated') {
        callStatus = 'answered';
      }

      // If Smartflo provides end_stamp, we can safely mark as completed even if call_status is blank
      if (!payload.call_status && payload.end_stamp && callStatus === 'initiated') {
        callStatus = 'completed';
      }

      // Find existing call log or create new one
      const { data: existingCall, error: findError } = await supabase
        .from('call_logs')
        .select('*')
        .eq('smartflo_call_id', callIdentifier)
        .eq('organization_id', organizationId)
        .single();

      if (findError && findError.code !== 'PGRST116') {
        console.error('Error finding existing call log:', findError);
        return;
      }

      // Use duration from Tata Tele webhook (prefer duration over billsec)
      const callDuration = payload.duration || payload.billsec || 0;
      const timelineEvents: TimelineEventPayload[] = [];

      // For inbound calls, find the agent by call_to_number (the number that received the call in CRM)
      let agentId: string | null = null;
      let isResolvedAgentAvailable = false;
      let resolvedAgentId: string = organizationId;

      if (callType === 'inbound') {
        let matchedAgents: CrmUserProfile[] | null = null;
        let searchNumber: string = '';
        let searchSource: string = '';

        // Strategy 1: Try to find agent by answered_agent_number (Actual Agent Mobile)
        // This is critical when agents are mapped by their real mobile numbers, not the DID
        if (payload.answered_agent_number) {
          console.log(`🔍 [Inbound Assignment] Strategy 1: Looking for agent by answered_agent_number: ${payload.answered_agent_number}`);
          matchedAgents = await TataTeleService.findAgentIdByPhone(
            organizationId,
            payload.answered_agent_number
          );
          if (matchedAgents && matchedAgents.length > 0) {
            searchNumber = payload.answered_agent_number || '';
            searchSource = 'answered_agent_number';
          }
        }

        // Strategy 2: If no agent found yet, check if it was a missed call and use missed_agent info
        if ((!matchedAgents || matchedAgents.length === 0) && payload.missed_agent) {
          // missed_agent can be a single number or comma-separated list. We'll try the first one.
          // Or sometimes it is an array in other systems, but here it's string|null.
          const missedAgents = payload.missed_agent.split(',').map(s => s.trim()).filter(Boolean);
          if (missedAgents.length > 0) {
            const firstMissedAgent = missedAgents[0];
            console.log(`🔍 [Inbound Assignment] Strategy 2: Looking for agent by missed_agent: ${firstMissedAgent}`);
            matchedAgents = await TataTeleService.findAgentIdByPhone(
              organizationId,
              firstMissedAgent
            );
            if (matchedAgents && matchedAgents.length > 0) {
              searchNumber = firstMissedAgent || '';
              searchSource = 'missed_agent';
            }
          }
        }

        // Strategy 3: If no agent found yet, try call_to_number (Virtual Number/DID)
        // This generally maps to the Organization or specific Agent DID if configured that way
        if ((!matchedAgents || matchedAgents.length === 0) && payload.call_to_number) {
          console.log(`🔍 [Inbound Assignment] Strategy 3: Looking for agent by call_to_number (DID): ${payload.call_to_number}`);
          matchedAgents = await TataTeleService.findAgentIdByPhone(
            organizationId,
            payload.call_to_number
          );
          if (matchedAgents && matchedAgents.length > 0) {
            searchNumber = payload.call_to_number || '';
            searchSource = 'call_to_number';
          }
        }

        if (matchedAgents && matchedAgents.length > 0) {
          console.log(`🔍 [Inbound Assignment] Found ${matchedAgents.length} agents matching ${searchSource}: ${searchNumber}`);

          // Get agent name from Tata Tele payload for verification
          const tataTeleAgentName = payload.answered_agent_name ||
            (payload.answered_agent && typeof payload.answered_agent === 'object' ? payload.answered_agent.name : null);

          const cleanedAgentNameFromPayload = tataTeleAgentName?.replace(/\+/g, ' ').trim().toLowerCase();
          console.log(`🔍 [Inbound Assignment] Tata Tele agent name (cleaned): '${cleanedAgentNameFromPayload}'`);

          let finalAgent: CrmUserProfile | undefined;

          // If multiple agents found, filter by name
          if (matchedAgents.length > 1 && cleanedAgentNameFromPayload) {
            console.log(`🔍 [Inbound Assignment] Multiple agents found, filtering by name...`);
            finalAgent = matchedAgents.find(agent => {
              const cleanedAgentNameFromDB = agent.name?.replace(/\+/g, ' ').trim().toLowerCase();
              console.log(`🔍 [Inbound Assignment] Comparing payload name '${cleanedAgentNameFromPayload}' with DB name '${cleanedAgentNameFromDB}' for agent ${agent.name} (${agent.id})`);
              return cleanedAgentNameFromDB === cleanedAgentNameFromPayload;
            });
            if (finalAgent) {
              console.log(`✅ [Inbound Assignment] Matched agent by name: ${finalAgent.name} (${finalAgent.id})`);
            } else {
              console.log(`⚠️ [Inbound Assignment] No agent name match for '${cleanedAgentNameFromPayload}'. Using first agent found by phone.`);
              finalAgent = matchedAgents[0];
            }
          } else if (matchedAgents.length === 1) {
            // Only one agent found, use it directly
            console.log(`✅ [Inbound Assignment] Only one agent found, using: ${matchedAgents[0]!.name} (${matchedAgents[0]!.id})`);
            finalAgent = matchedAgents[0]!;
          } else {
            // Multiple agents but no name to compare, use first
            console.log(`⚠️ [Inbound Assignment] No answered_agent_name in payload. Using first agent found by phone.`);
            finalAgent = matchedAgents[0];
          }

          if (finalAgent) {
            agentId = finalAgent.id;
            // Check if agent is explicitly available for calls
            isResolvedAgentAvailable = !!finalAgent.is_available_for_calls;
            resolvedAgentId = finalAgent.id;
            console.log(`✅ [Inbound Assignment] Final resolved agent ID: ${agentId}, Available: ${isResolvedAgentAvailable}`);
          } else {
            console.log(`❌ [Inbound Assignment] Could not resolve a specific agent ID. Defaulting to organizationId.`);
            agentId = null; // Ensure agentId is explicitly null if no agent is resolved
            resolvedAgentId = organizationId; // Fallback to organizationId for timeline events if no agent
          }
        } else {
          console.log(`❌ [Inbound Assignment] No agents found. Checked answered_agent_number=${payload.answered_agent_number}, call_to_number=${payload.call_to_number}`);
        }
      }

      // For outbound calls (clicktocall), find the lead_id from the existing call log
      let leadId: string | null = null;

      if (callType === 'outbound') {
        console.log(`🔍 [Outbound Call] Looking for existing call log with call_id: ${callIdentifier}`);

        // For outbound calls, we should have created a call log when the call was initiated
        // However, Tata Tele sends different identifiers in webhook (uuid) vs API response (ref_id)
        // So we need to search by multiple criteria: agent phone + lead phone + recent time

        const agentPhone = payload.answered_agent_number || payload.caller_id_number;
        const leadPhone = payload.call_to_number;
        const normalizedStartTime = normalizeTataTimestampToIso(payload.start_stamp);
        const callTime = normalizedStartTime ? new Date(normalizedStartTime) : new Date();
        const fiveMinutesAgo = new Date(callTime.getTime() - 5 * 60 * 1000); // 5 minutes before call

        console.log(`🔍 [Outbound Call] Searching by: agent_phone=${agentPhone}, lead_phone=${leadPhone}, time>=${fiveMinutesAgo.toISOString()}`);

        // Try to find by exact call_id first
        const { data: initialOutboundCall, error: outboundCallError } = await supabase
          .from('call_logs')
          .select('lead_id, agent_id, id')
          .eq('smartflo_call_id', callIdentifier)
          .eq('organization_id', organizationId)
          .single();

        // Use let variable to allow reassignment
        let existingOutboundCall = initialOutboundCall;

        // If not found by call_id, search by agent phone + lead phone + recent time
        if (!existingOutboundCall && agentPhone && leadPhone) {
          console.log(`🔍 [Outbound Call] Call ID not found, searching by phone numbers and time...`);

          const { data: recentCalls, error: recentCallError } = await supabase
            .from('call_logs')
            .select('lead_id, agent_id, id, smartflo_call_id, called_number')
            .eq('organization_id', organizationId)
            .eq('call_type', 'outbound')
            .gte('call_start_time', fiveMinutesAgo.toISOString())
            .order('call_start_time', { ascending: false })
            .limit(10);

          if (recentCallError) {
            console.error('❌ [Outbound Call] Error searching recent calls:', recentCallError);
          } else if (recentCalls && recentCalls.length > 0) {
            console.log(`🔍 [Outbound Call] Found ${recentCalls.length} recent outbound calls, matching by phone...`);

            // Clean phone numbers for comparison
            const cleanLeadPhone = LeadValidator.cleanPhone(leadPhone);

            // Find matching call by phone numbers
            const tempOutboundCall = recentCalls.find(call => {
              const cleanCalledNumber = LeadValidator.cleanPhone(call.called_number || '');
              const match = cleanCalledNumber === cleanLeadPhone;
              if (match) {
                console.log(`✅ [Outbound Call] Matched call by phone: ${call.id}, smartflo_call_id: ${call.smartflo_call_id}`);
              }
              return match;
            }) || null;
            if (tempOutboundCall) {
              existingOutboundCall = tempOutboundCall;
            }
          }
        }

        if (outboundCallError && outboundCallError.code !== 'PGRST116') {
          console.error('❌ [Outbound Call] Error finding existing call log:', outboundCallError);
        } else if (existingOutboundCall) {
          leadId = existingOutboundCall.lead_id;
          // If agentId is not set yet, get it from the existing call log
          if (!agentId && existingOutboundCall.agent_id) {
            agentId = existingOutboundCall.agent_id;
            resolvedAgentId = existingOutboundCall.agent_id;
          }
          console.log(`✅ [Outbound Call] Found existing call log with lead_id: ${leadId}, agent_id: ${agentId}`);
        } else {
          console.log(`⚠️ [Outbound Call] No existing call log found for call_id: ${callIdentifier}`);
        }
      }

      // For inbound calls, check if lead exists and create one if not
      if (callType === 'inbound') {
        const callerNumber = callerIdentifier;

        if (callerNumber && typeof callerNumber === 'string') {
          // Clean phone number for checking
          const cleanedPhone = LeadValidator.cleanPhone(callerNumber);

          if (cleanedPhone) {
            console.log(`🔍 [Inbound Call] Checking for existing lead with phone: ${cleanedPhone}`);

            // Check for existing lead by phone number
            // We need to check all possible phone number formats in the database
            // Since phone numbers might be stored in different formats, we'll fetch and normalize
            const { data: existingLeadsData, error: leadCheckError } = await supabase
              .from('leads')
              .select('id, full_name, phone, mobile, assigned_to')
              .eq('organization_id', organizationId)
              .or(`phone.not.is.null,mobile.not.is.null`)
              .limit(100); // Get more leads to check for normalized matches

            let existingLeads: Record<string, unknown> | null = null;

            if (!leadCheckError && existingLeadsData && existingLeadsData.length > 0) {
              // Normalize and compare phone numbers
              for (const lead of existingLeadsData) {
                const leadPhoneNormalized = LeadValidator.cleanPhone(lead.phone as string);
                const leadMobileNormalized = LeadValidator.cleanPhone(lead.mobile as string);

                if ((leadPhoneNormalized && leadPhoneNormalized === cleanedPhone) ||
                  (leadMobileNormalized && leadMobileNormalized === cleanedPhone)) {
                  existingLeads = lead;
                  break;
                }
              }
            }

            if (leadCheckError && leadCheckError.code !== 'PGRST116') {
              console.error('❌ Error checking for existing lead:', leadCheckError);
            } else if (existingLeads) {
              const existingLeadRecord = existingLeads as Record<string, unknown>;
              leadId = existingLeadRecord.id as string | null;
              console.log(`✅ [Inbound Call] Found existing lead: ${leadId} (${(existingLeadRecord.full_name as string) || 'No name'})`);

              // Enforcement: If existing lead exists but is unassigned, assign it to answering agent or via rule
              if (!existingLeadRecord.assigned_to) {
                if (agentId) {
                  console.log(`✅ [Inbound Call] Enforcing assignment of existing lead ${leadId} to answering agent ${agentId}`);
                  await supabase.from('leads').update({ assigned_to: agentId }).eq('id', leadId);
                } else {
                  console.log(`🔄 [Inbound Call] Existing lead ${leadId} is unassigned. Triggering rule.`);
                  await TataTeleService.runInboundAssignmentRule(organizationId, leadId as string);
                }
              }
            } else {
              // No lead exists, create a new one
              console.log(`📝 [Inbound Call] No lead found, creating new lead for phone: ${cleanedPhone}`);

              // Check for duplicates using duplicate service (to respect 90-day cooldown)
              const duplicateCheckData = {
                phone: cleanedPhone,
                mobile: cleanedPhone,
                organization_id: organizationId
              };

              const duplicateCheck = await DuplicateLeadService.shouldCreateLead(duplicateCheckData, 'reject');

              if (!duplicateCheck.shouldCreate) {
                console.log(`🚫 [Inbound Call] Duplicate lead detected, skipping creation: ${duplicateCheck.reason}`);
                if (duplicateCheck.duplicateResult?.existingLead) {
                  leadId = duplicateCheck.duplicateResult.existingLead.id;
                  console.log(`✅ [Inbound Call] Using existing lead: ${leadId}`);
                }
              } else {
                // Generate unique lead ID
                const newLeadId = `tt_inbound_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;

                // Create new lead with available data
                const newLeadData = {
                  id: newLeadId,
                  full_name: 'Unknown Tata',
                  first_name: 'Unknown',
                  last_name: 'Tata',
                  phone: cleanedPhone,
                  mobile: cleanedPhone,
                  organization_id: organizationId,
                  assigned_to: agentId, // Assign to the agent who answered (if resolved)
                  lead_source: 'Inbound Call',
                  subsource: callStatus ? (callStatus.charAt(0).toUpperCase() + callStatus.slice(1)) : 'Missed',
                  status: 'Contacted', // Set to "Contacted" since they actually called
                  priority: 'Normal' as const,
                  private: false,
                  email_opt_out: false,
                  // Add any additional data from payload if available
                  description: `Inbound call received via Tata Tele. Call ID: ${callIdentifier}${payload.recording_url ? ` Recording: ${payload.recording_url}` : ''}`,
                  activity_time: normalizeTataTimestampToIso(payload.start_stamp) || new Date().toISOString()
                };

                const { data: createdLead, error: createError } = await supabase
                  .from('leads')
                  .insert(newLeadData)
                  .select()
                  .single();

                if (createError) {
                  console.error('❌ [Inbound Call] Error creating new lead:', createError);
                } else {
                  leadId = createdLead.id;
                  console.log(`✅ [Inbound Call] Created new lead: ${leadId} for phone: ${cleanedPhone}`);
                  const leadName = createdLead.full_name ||
                    `${createdLead.first_name || ''} ${createdLead.last_name || ''}`.trim() ||
                    createdLead.phone ||
                    'Unknown Lead';

                  timelineEvents.push({
                    lead_id: createdLead.id,
                    event_type: 'assignment',
                    event_subtype: 'lead_assigned',
                    title: 'Lead Created from Inbound Call',
                    description: `New lead "${leadName}" was created from inbound Tata Tele call${payload.answered_agent_name ? ` answered by ${payload.answered_agent_name}` : ''}.`,
                    metadata: {
                      created_via: 'tata_tele_inbound_call',
                      call_id: callIdentifier,
                      caller_number: payload.caller_id_number || cleanedPhone,
                      agent_number: payload.answered_agent_number || null,
                      recording_url: payload.recording_url || null
                    },
                    priority: 'normal',
                    is_private: false,
                    event_date: new Date().toISOString(),
                    agent_id: agentId || organizationId,
                    organization_id: organizationId
                  });

                  // If lead was created but agent wasn't resolved, run assignment rule
                  if (!agentId) {
                    const assignedAgentId = await TataTeleService.runInboundAssignmentRule(organizationId, createdLead.id);
                    if (assignedAgentId) {
                      agentId = assignedAgentId;
                    }
                  }
                }
              }
            }
          }
        }
      }

      // Use already resolved customerNumberWithPrefix from top of function

      const callLogData = {
        organization_id: organizationId,
        smartflo_call_id: callIdentifier,
        agent_id: agentId, // CRITICAL: Store the resolved agent ID
        call_type: callType,
        caller_number: callType === 'inbound' ? payload.caller_id_number : payload.call_to_number,
        called_number: callType === 'inbound' ? payload.call_to_number : payload.caller_id_number,
        call_status: callStatus,
        call_duration: callDuration,
        call_start_time: normalizeTataTimestampToIso(payload.start_stamp),
        call_end_time: normalizeTataTimestampToIso(payload.end_stamp),
        recording_url: payload.recording_url,
        call_outcome: null,
        lead_id: leadId, // Link to created or existing lead
        // Store Tata Tele agent information
        tata_agent_id: payload.answered_agent || payload.missed_agent,
        tata_agent_name: payload.answered_agent_name,
        tata_agent_number: payload.answered_agent_number,
        // Store complete webhook metadata as JSONB for all fields
        webhook_metadata: {
          uuid: callIdentifier,
          ref_id: payload.ref_id,
          call_to_number: payload.call_to_number,
          caller_id_number: payload.caller_id_number,
          start_stamp: payload.start_stamp,
          answer_stamp: payload.answer_stamp,
          end_stamp: payload.end_stamp,
          hangup_cause: payload.hangup_cause,
          billsec: payload.billsec,
          digits_dialed: payload.digits_dialed,
          direction: payload.direction,
          duration: payload.duration,
          answered_agent: payload.answered_agent,
          answered_agent_name: payload.answered_agent_name,
          answered_agent_number: payload.answered_agent_number,
          missed_agent: payload.missed_agent,
          call_flow: payload.call_flow,
          broadcast_lead_fields: payload.broadcast_lead_fields,
          recording_url: payload.recording_url,
          recording_name: payload.recording_name,
          call_status: payload.call_status,
          call_id: payload.call_id,
          outbound_sec: payload.outbound_sec,
          agent_ring_time: payload.agent_ring_time,
          agent_transfer_ring_time: payload.agent_transfer_ring_time,
          billing_circle: payload.billing_circle,
          call_connected: payload.call_connected,
          aws_call_recording_identifier: payload.aws_call_recording_identifier,
          customer_number_with_prefix: customerNumberWithPrefix,
          campaign_name: payload.campaign_name,
          campaign_id: payload.campaign_id,
          customer_ring_time: payload.customer_ring_time,
          reason_key: payload.reason_key
        }
      };

      if (existingCall) {
        // Update existing call log
        // Only update lead_id if we found/created one and existing call doesn't have it
        const updateData = { ...callLogData };
        if (!existingCall.lead_id && leadId) {
          updateData.lead_id = leadId;
        } else if (existingCall.lead_id) {
          // Preserve existing lead_id
          updateData.lead_id = existingCall.lead_id;
        }

        const { error: updateError } = await supabase
          .from('call_logs')
          .update(updateData)
          .eq('id', existingCall.id);

        if (updateError) {
          console.error('Error updating call log:', updateError);
        } else {
          console.log('✅ Updated call log:', existingCall.id);
          if (leadId && !existingCall.lead_id) {
            console.log(`🔗 Linked call log to lead: ${leadId}`);
          }
        }
      } else {
        // Create new call log
        const { data: newCall, error: insertError } = await supabase
          .from('call_logs')
          .insert(callLogData)
          .select()
          .single();

        if (insertError) {
          console.error('Error creating call log:', insertError);
        } else {
          console.log('✅ Created new call log:', newCall.id);

          if (callType === 'inbound' && leadId) {
            const directionLabel = 'Inbound';
            const callDescriptionParts: string[] = [];
            if (callStatus) {
              callDescriptionParts.push(`Status: ${callStatus}`);
            }
            if (payload.caller_id_number) {
              callDescriptionParts.push(`Caller: ${payload.caller_id_number}`);
            }
            if (payload.call_to_number) {
              callDescriptionParts.push(`Destination: ${payload.call_to_number}`);
            }

            timelineEvents.push({
              lead_id: leadId,
              event_type: 'call',
              event_subtype: 'inbound_call',
              title: `${directionLabel} Call via Tata Tele`,
              description: callDescriptionParts.join(' • ') || `${directionLabel} call logged via Tata Tele`,
              metadata: {
                created_via: 'tata_tele_call',
                call_id: callIdentifier,
                call_status: callStatus,
                call_duration: callDuration,
                recording_url: payload.recording_url || null,
                caller_number: payload.caller_id_number || null,
                called_number: payload.call_to_number || null,
                agent_number: payload.answered_agent_number || null,
                agent_name: payload.answered_agent_name || null
              },
              priority: 'normal',
              is_private: false,
              event_date: normalizeTataTimestampToIso(payload.start_stamp) || new Date().toISOString(),
              agent_id: resolvedAgentId,
              organization_id: organizationId,
              duration: callDuration || null
            });
          }
        }
      }

      // Fallback: If agentId is still null (e.g. missed call "no_agent_found"), try to assign via AssignmentService
      if (callType === 'inbound' && !agentId && leadId) {
        console.log('⚠️ [Inbound Assignment] No specific agent identified (e.g. missed call). Attempting fallback assignment via AssignmentService.');
        try {
          const fallbackAgentId = await AssignmentService.assignLeadToRule(
            { id: leadId },
            organizationId,
            null, // No specific rule, use organization default/random
            'round_robin'
          );

          if (fallbackAgentId) {
            agentId = fallbackAgentId;
            isResolvedAgentAvailable = true; // Fallback assignment implies availability/selection
            resolvedAgentId = fallbackAgentId;
            console.log(`✅ [Inbound Assignment] Assigned agent via fallback: ${agentId}`);
          } else {
            console.log('❌ [Inbound Assignment] Fallback assignment failed to return an agent.');
          }
        } catch (err) {
          console.error('❌ [Inbound Assignment] Error during fallback assignment:', err);
        }
      }

      // Handle agent assignment for inbound calls
      console.log(`🔍 [Inbound Assignment] Checking conditions: callType=${callType}, agentId=${agentId}, leadId=${leadId}`);

      // We proceed if there is a resolved agentId from our lookup strategies (answered_agent, missed_agent, or call_to_number)
      if (callType === 'inbound' && agentId) {
        console.log(`✅ [Inbound Assignment] Processing inbound call assignment for agent: ${agentId}`);

        // Update agent's current call using the resolved agent ID
        if (agentId && typeof agentId === 'string' && callIdentifier && typeof callIdentifier === 'string') {
          await supabase
            .from('users')
            .update({
              current_call_id: callIdentifier,
              last_seen: new Date().toISOString()
            })
            .eq('id', agentId);
          console.log(`✅ [Inbound Assignment] Updated agent ${agentId} current_call_id`);

          // Schedule fallback clear for inbound call
          this.scheduleAutoClear(callIdentifier, agentId);
        }

        // Update call log with agent info
        if (agentId && typeof agentId === 'string') {
          await supabase
            .from('call_logs')
            .update({ agent_id: agentId })
            .eq('smartflo_call_id', callIdentifier);
          console.log(`✅ [Inbound Assignment] Updated call log with agent_id: ${agentId}`);
        }

        // Auto-assign lead to the agent who answered the inbound call
        // CRITICAL: Only assign if agent is marked as available for calls
        if (leadId && agentId) {
          if (!isResolvedAgentAvailable) {
            console.log(`🚫 [Inbound Assignment] Skipping lead assignment for agent ${agentId} because is_available_for_calls is FALSE.`);
          } else {
            console.log(`🔍 [Inbound Assignment] Attempting to assign lead ${leadId} to agent ${agentId}...`);

            // First check if lead is already assigned
            const { data: currentLead, error: leadCheckError } = await supabase
              .from('leads')
              .select('assigned_to')
              .eq('id', leadId)
              .single();

            if (leadCheckError) {
              console.error('❌ [Inbound Assignment] Error checking lead:', leadCheckError);
            } else {
              console.log(`🔍 [Inbound Assignment] Current lead assigned_to: ${currentLead?.assigned_to}`);

              if (!currentLead?.assigned_to) {
                const { error: assignError, data: updatedLead } = await supabase
                  .from('leads')
                  .update({ assigned_to: agentId })
                  .eq('id', leadId)
                  .select('assigned_to')
                  .single();

                if (assignError) {
                  console.error('❌ [Inbound Assignment] Error assigning lead to agent:', assignError);
                } else {
                  console.log(`✅ [Inbound Assignment] Lead ${leadId} assigned to agent ${agentId} (${payload.answered_agent_name || payload.answered_agent_number}). Updated assigned_to: ${updatedLead?.assigned_to}`);

                  // Create timeline event for assignment
                  timelineEvents.push({
                    lead_id: leadId,
                    event_type: 'assignment',
                    event_subtype: 'lead_assigned',
                    title: 'Lead Assigned via Inbound Call',
                    description: `Lead was automatically assigned to ${payload.answered_agent_name || 'agent'} who answered the inbound call.`,
                    metadata: {
                      assigned_via: 'tata_tele_inbound_call',
                      call_id: callIdentifier,
                      agent_name: payload.answered_agent_name,
                      agent_number: payload.answered_agent_number
                    },
                    priority: 'normal',
                    is_private: false,
                    event_date: new Date().toISOString(),
                    agent_id: agentId,
                    organization_id: organizationId
                  });
                }
              } else {
                console.log(`ℹ️ [Inbound Assignment] Lead ${leadId} is already assigned to ${currentLead.assigned_to}, skipping assignment`);
              }
            }
          }
        } else {
          console.log(`⚠️ [Inbound Assignment] Cannot assign lead: leadId=${leadId}, agentId=${agentId}`);
        }
      } else {
        console.log(`ℹ️ [Inbound Assignment] Skipping inbound assignment: callType=${callType}, answered_agent=${payload.answered_agent}`);
      }

      // Handle missed calls
      if (callStatus === 'no_answer' || callStatus === 'missed') {
        console.log('🚨 Missed call detected:', callIdentifier);
        // TODO: Send notification to organization about missed call
      }

      // Handle call completion - clear agent's current_call_id for any end state
      if (callStatus === 'completed' || callStatus === 'answered' || callStatus === 'failed' ||
        callStatus === 'busy' || callStatus === 'no_answer' || callStatus === 'missed') {
        console.log(`🔄 Clearing current_call_id for ended call: ${callStatus}`);

        // Emit socket event for call completion with conversation BEFORE clearing agent status
        // Only emit if call was answered/completed AND there was actual conversation (billsec > 0)
        const hadConversation = (callStatus === 'answered' || callStatus === 'completed') &&
          (payload.billsec > 0 || callDuration > 0);

        if (hadConversation && leadId && agentId && this.io && typeof this.io === 'object' && 'emit' in this.io) {
          console.log(`📡 [Socket] Emitting call-completed event for lead ${leadId}, agent ${agentId}`);
          console.log(`📡 [Socket] Call details: status=${callStatus}, billsec=${payload.billsec}, duration=${callDuration}`);

          (this.io as { emit: (event: string, data: Record<string, unknown>) => void }).emit('call-completed', {
            leadId,
            agentId,
            organizationId,
            callId: callIdentifier,
            callStatus,
            callDuration: callDuration || payload.billsec,
            recordingUrl: payload.recording_url,
            timestamp: new Date().toISOString()
          });

          console.log('✅ [Socket] call-completed event emitted successfully');
        } else {
          if (!hadConversation) {
            console.log(`ℹ️ [Socket] Skipping call-completed event: no conversation (status=${callStatus}, billsec=${payload.billsec})`);
          } else if (!leadId) {
            console.log('ℹ️ [Socket] Skipping call-completed event: no leadId');
          } else if (!agentId) {
            console.log('ℹ️ [Socket] Skipping call-completed event: no agentId');
          } else if (!this.io) {
            console.log('⚠️ [Socket] Skipping call-completed event: Socket.IO not initialized');
          }
        }

        // Free up agent
        if (callIdentifier && typeof callIdentifier === 'string') {
          const { error: clearError } = await supabase
            .from('users')
            .update({ current_call_id: null })
            .eq('current_call_id', callIdentifier);

          if (clearError) {
            console.error('Error clearing current_call_id:', clearError);
          } else {
            console.log(' Agent freed up successfully');
          }

          // Cancel any scheduled fallback clear since webhook arrived
          this.clearAutoClearTimer(callIdentifier);
        }
      }

      if (timelineEvents.length > 0) {
        await TataTeleService.createTimelineEvents(timelineEvents);
      }

    } catch (error) {
      console.error('Error in processWebhook:', error);
    }
  }

  /**
   * Get call logs for an organization
   */
  static async getCallLogs(organizationId: string, limit: number = 50): Promise<CallLog[]> {
    try {
      const { data, error } = await supabase
        .from('call_logs')
        .select(`
          *,
          leads!left(id, full_name, phone, email),
          users!call_logs_agent_id_fkey(id, name, phone)
        `)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Error fetching call logs:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getCallLogs:', error);
      return [];
    }
  }

  /**
   * Update call outcome
   */
  static async updateCallOutcome(
    callId: string,
    outcome: CallLog['call_outcome'],
    notes?: string
  ): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('call_logs')
        .update({
          call_outcome: outcome,
          notes: notes || null
        })
        .eq('id', callId);

      if (error) {
        console.error('Error updating call outcome:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Error in updateCallOutcome:', error);
      return false;
    }
  }

  static async testConnection(params: {
    organizationToken: string;
    apiKey: string;
    apiSecret: string;
    accountId: string;
    phoneNumber: string;
  }): Promise<{ success: boolean; message: string }> {
    try {
      console.log('🔍 Testing Tata Tele connection...');
      console.log('📋 Test parameters:', {
        organizationToken: params.organizationToken,
        apiKey: params.apiKey?.substring(0, 20) + '...',
        apiSecret: params.apiSecret ? '***' : 'missing',
        accountId: params.accountId
      });

      // Test the API credentials by making a simple API call
      const response = await fetch('https://api-smartflo.tatateleservices.com/v1/click_to_call_support', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          customer_number: params.phoneNumber,
          api_key: params.apiKey,
          async: 1
        })
      });

      if (response.ok) {
        const data = await response.json();
        console.log('✅ Tata Tele connection test successful:', data);
        return {
          success: true,
          message: 'Tata Tele API credentials are valid'
        };
      } else {
        const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
        console.log('❌ Tata Tele connection test failed:', {
          status: response.status,
          statusText: response.statusText,
          error: errorData
        });
        return {
          success: false,
          message: `API test failed: ${errorData.message || response.statusText || 'Invalid credentials'}`
        };
      }
    } catch (error) {
      console.error('❌ Tata Tele connection test error:', error);
      return {
        success: false,
        message: `Failed to connect to Tata Tele API: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  private static async findAgentIdByPhone(organizationId: string, phoneNumber?: string | null): Promise<CrmUserProfile[] | null> {
    if (!phoneNumber) {
      console.log('🔍 [findAgentIdByPhone] No phone number provided');
      return null;
    }

    try {
      const rawInput = phoneNumber.trim();
      // Use cleaned version only if it's potentially a full phone number (10+ digits)
      const cleanedAgentNumber = rawInput.length >= 10 ? LeadValidator.cleanPhone(rawInput) : rawInput;

      console.log(`🔍 [findAgentIdByPhone] Looking for agent with: ${rawInput} (effective: ${cleanedAgentNumber}) in org: ${organizationId}`);

      // Fetch all agents in the organization
      const { data: agents, error } = await supabase
        .from('users')
        .select('id, name, phone, extension, tata_extension, is_available_for_calls')
        .eq('organization_id', organizationId)
        .eq('role', 'agent');

      if (error) {
        console.error('❌ [findAgentIdByPhone] Error fetching agents:', error);
        return null;
      }

      if (!agents || agents.length === 0) {
        console.log('🔍 [findAgentIdByPhone] No agents found in organization');
        return null;
      }

      const matchingAgents: CrmUserProfile[] = [];

      // Normalize and compare
      for (const agent of agents) {
        // 1. Match by Tata Specific Extension (Highest Priority)
        if (agent.tata_extension && agent.tata_extension === rawInput) {
          console.log(`✅ [findAgentIdByPhone] Matched via tata_extension: ${agent.name}`);
          matchingAgents.push(agent as unknown as CrmUserProfile);
          continue;
        }

        // 2. Match by General Extension (Fallback)
        if (agent.extension && agent.extension === rawInput) {
          console.log(`✅ [findAgentIdByPhone] Matched via extension: ${agent.name}`);
          matchingAgents.push(agent as unknown as CrmUserProfile);
          continue;
        }

        // 3. Match by Phone Number (Last 10 digits)
        if (cleanedAgentNumber && cleanedAgentNumber.length >= 10) {
          const agentPhone = LeadValidator.cleanPhone(agent.phone as string);
          if (agentPhone && agentPhone === cleanedAgentNumber) {
            console.log(`✅ [findAgentIdByPhone] Matched via phone: ${agent.name}`);
            matchingAgents.push(agent as unknown as CrmUserProfile);
          }
        }
      }

      return matchingAgents.length > 0 ? matchingAgents : null;
    } catch (err) {
      console.error('❌ [findAgentIdByPhone] Exception while finding agent:', err);
      return null;
    }
  }

  /**
   * Create timeline events
   */
  static async createTimelineEvents(events: TimelineEventPayload[]): Promise<void> {
    if (!events || events.length === 0) return;

    try {
      const { error } = await supabase
        .from('timeline_events')
        .insert(events);

      if (error) {
        console.error('❌ Error creating timeline events:', error);
      } else {
        console.log(`✅ Created ${events.length} timeline events`);
      }
    } catch (error) {
      console.error('❌ Exception in createTimelineEvents:', error);
    }
  }

  /**
   * NEW: Emit real-time status updates for all call states.
   * This handles the matching and emission logic for Tata Tele calls.
   */
  static async emitRealtimeCallStatus(payload: Record<string, unknown>, organizationId: string, ioOverride?: unknown): Promise<void> {
    try {
      const io = (ioOverride || (this as unknown as { io?: unknown }).io) as { emit: (event: string, ...args: unknown[]) => void } | undefined;
      if (!io || typeof io.emit !== 'function') return;

      const p = payload as {
        uuid?: string;
        call_id?: string;
        ref_id?: string;
        call_status?: string;
        direction?: string;
        call_connected?: boolean;
        agent_number?: string;
        answered_agent_number?: string;
        call_to_number?: string;
        destination_number?: string;
        caller_id_number?: string;
        from_number?: string;
        duration?: string | number;
        billsec?: string | number;
        recording_url?: string;
      };
      const callId = (p.uuid || p.call_id || p.ref_id) as string;
      let callStatus = ((p.call_status || '') as string).toLowerCase();
      const direction = ((p.direction || 'outbound') as string).toLowerCase();

      // Map statuses for UI consistency
      if (p.call_connected === true) callStatus = 'answered';

      // Resolve Agent & Lead
      let agentId = null;
      let leadId = null;

      const agentPhone = direction.includes('outbound')
        ? (p.agent_number || p.answered_agent_number)
        : (p.answered_agent_number || p.call_to_number);

      const customerPhone = direction.includes('outbound')
        ? (p.destination_number || p.call_to_number)
        : (p.caller_id_number || p.from_number);

      if (agentPhone) {
        const agents = await this.findAgentIdByPhone(organizationId, agentPhone as string);
        if (agents && agents.length > 0) agentId = agents[0]?.id;
      }

      if (customerPhone) {
        const cleanedCustomer = (customerPhone as string).replace(/\D/g, '').slice(-10);
        const { data: lead } = await supabase
          .from('leads')
          .select('id')
          .eq('organization_id', organizationId)
          .filter('phone', 'ilike', `%${cleanedCustomer}%`)
          .maybeSingle();
        if (lead) leadId = lead.id;
      }

      if (!agentId || !leadId) return;

      const terminalStates = ['completed', 'failed', 'busy', 'no_answer', 'missed', 'hangup', 'normal_clearing'];
      const isTerminal = terminalStates.includes(callStatus);
      const eventName = isTerminal ? 'call-completed' : 'call-status-update';

      const broadcastPayload = {
        leadId,
        agentId,
        organizationId,
        callId,
        callStatus: isTerminal ? 'completed' : callStatus,
        callDuration: parseInt((p.duration || p.billsec || '0') as string, 10),
        recordingUrl: p.recording_url || null,
        timestamp: new Date().toISOString()
      };

      console.log(`📡 [Tata Realtime] Emitting ${eventName} for Lead: ${leadId}, Agent: ${agentId}, Status: ${callStatus}`);
      io.emit(eventName, broadcastPayload);
    } catch (err) {
      console.error('❌ Error emitting Tata realtime status:', err);
    }
  }

  /**
   * Run assignment rule for unassigned inbound leads
   */
  static async runInboundAssignmentRule(organizationId: string, leadId: string): Promise<string | null> {
    try {
      console.log(`⚖️ [TataTeleService] Running inbound assignment rule for lead: ${leadId}`);

      // Rule: Assign to the most recently active available agent
      const availableAgents = await this.getAvailableAgents(organizationId);
      if (availableAgents && availableAgents.length > 0) {
        const agentId = availableAgents[0]!.agent_id;
        const { error: updateError } = await supabase.from('leads').update({ assigned_to: agentId }).eq('id', leadId);

        if (updateError) {
          console.error(`❌ [TataTeleService] Error applying assignment rule:`, updateError);
          return null;
        }

        console.log(`✅ [TataTeleService] Rule assigned lead ${leadId} to agent ${agentId}`);
        return agentId;
      }

      console.log(`⚠️ [TataTeleService] No available agents found for assignment rule`);
      return null;
    } catch (error) {
      console.error('💥 [TataTeleService] Error in runInboundAssignmentRule:', error);
      return null;
    }
  }
}


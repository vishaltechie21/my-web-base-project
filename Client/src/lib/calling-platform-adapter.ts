// Calling Platform Adapter
// This adapter pattern allows the system to work with multiple calling platforms
// (Tata Tele, CallerDesk, etc.) by detecting which platform is configured for an organization

import { supabase } from '../../supabase/lib/supabase';
import type { Database } from '../../supabase/types/database.types';
import { tataTeleAPI, type InitiateCallRequest as TataTeleInitiateCallRequest, type InitiateCallResponse, type TataTeleAgent } from './tata-tele-api';
import { callerdeskAPI, type InitiateCallRequest as CallerDeskInitiateCallRequest, type CallerDeskAgent } from './callerdesk-api';

export type CallingPlatform = 'tata_tele' | 'callerdesk' | null;

export interface UnifiedCallLog {
  id: string;
  organization_id: string;
  lead_id: string | null;
  agent_id: string | null;
  call_id: string;
  calling_platform: CallingPlatform;
  call_type: 'inbound' | 'outbound';
  caller_number: string | null;
  called_number: string | null;
  call_status: 'initiated' | 'ringing' | 'answered' | 'completed' | 'failed' | 'busy' | 'no_answer' | 'missed';
  call_duration: number;
  call_start_time: string | null;
  call_end_time: string | null;
  recording_url: string | null;
  call_outcome: 'interested' | 'not_interested' | 'callback_requested' | 'wrong_number' | 'no_response' | 'other' | null;
  notes: string | null;
  created_at: string;
  title?: string;
  leads?: {
    id: string;
    full_name: string;
    phone: string;
    email: string;
  };
  users?: {
    id: string;
    name: string;
    phone: string;
  };
}

export interface UnifiedAgent {
  agent_id: string;
  agent_name: string;
  agent_phone: string | null;
  is_available: boolean;
  last_seen: string | null;
  current_call_id: string | null;
}

type CallLogWithRelations = Database['public']['Tables']['call_logs']['Row'] & {
  leads?: {
    id: string;
    full_name: string;
    phone: string;
    email: string;
  } | null;
  users?: {
    id: string;
    name: string;
    phone: string;
  } | null;
};

/**
 * Detects which calling platform is configured for an organization
 */
export async function detectCallingPlatform(organizationId: string): Promise<CallingPlatform> {
  try {
    // Check Tata Tele first
    const { data: tataTeleConfig, error: tataError } = await supabase
      .from('organization_tata_tele_config')
      .select('id, calling_platform')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .eq('calling_platform', 'tata_tele')
      .maybeSingle();

    if (!tataError && tataTeleConfig) {
      return 'tata_tele';
    }

    // Check CallerDesk
    const { data: callerDeskConfig, error: callerDeskError } = await supabase
      .from('organization_tata_tele_config')
      .select('id, calling_platform')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .eq('calling_platform', 'callerdesk')
      .maybeSingle();

    // Ignore PGRST205 (table doesn't exist) and PGRST116 (no rows found) errors
    if (!callerDeskError || (callerDeskError.code === 'PGRST116')) {
      if (callerDeskConfig) {
        return 'callerdesk';
      }
    }

    return null;
  } catch (error) {
    console.error('Error detecting calling platform:', error);
    return null;
  }
}

/**
 * Unified API for initiating calls across different platforms
 */
export async function initiateCall(
  organizationToken: string,
  request: {
    leadId?: string;
    phoneNumber: string;
    agentId: string;
    campaignId?: string;
    campaignName?: string;
  }
): Promise<InitiateCallResponse> {
  try {
    // Get organization ID from token
    const { data: organization, error: orgError } = await supabase
      .from('users')
      .select('id')
      .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
      .eq('role', 'organization')
      .single();

    if (orgError || !organization) {
      return {
        success: false,
        callId: '',
        message: 'Organization not found',
        error: 'ORGANIZATION_NOT_FOUND'
      };
    }

    // Detect platform
    const platform = await detectCallingPlatform(organization.id);

    if (!platform) {
      return {
        success: false,
        callId: '',
        message: 'No calling platform configured for this organization',
        error: 'NO_PLATFORM_CONFIGURED'
      };
    }

    // Route to appropriate platform
    if (platform === 'tata_tele') {
      const tataRequest: TataTeleInitiateCallRequest = {
        organizationToken,
        ...request
      };
      return await tataTeleAPI.initiateCall(tataRequest);
    } else if (platform === 'callerdesk') {
      const callerDeskRequest: CallerDeskInitiateCallRequest = {
        organizationToken,
        ...request
      };
      return await callerdeskAPI.initiateCall(callerDeskRequest);
    }

    return {
      success: false,
      callId: '',
      message: 'Unknown calling platform',
      error: 'UNKNOWN_PLATFORM'
    };
  } catch (error) {
    console.error('Error in initiateCall adapter:', error);
    return {
      success: false,
      callId: '',
      message: error instanceof Error ? error.message : 'Failed to initiate call',
      error: 'INTERNAL_ERROR'
    };
  }
}

/**
 * Unified API for getting call logs across different platforms
 */
export async function getCallLogs(
  organizationToken: string,
  limit: number = 50
): Promise<UnifiedCallLog[]> {
  try {
    // Get organization ID from token
    const { data: organization, error: orgError } = await supabase
      .from('users')
      .select('id')
      .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
      .eq('role', 'organization')
      .single();

    if (orgError || !organization) {
      return [];
    }

    // Get all call logs from database (both platforms)
    const { data: callLogs, error: logsError } = await supabase
      .from('call_logs')
      .select(`
        *,
        leads!lead_id(id, full_name, phone, email),
        users!agent_id(id, name, phone)
      `)
      .eq('organization_id', organization.id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (logsError) {
      console.error('Error fetching call logs:', logsError);
      return [];
    }

    // Transform to unified format
    const typedCallLogs: CallLogWithRelations[] = (callLogs ?? []) as CallLogWithRelations[];

    return typedCallLogs.map((log): UnifiedCallLog => ({
      id: log.id,
      organization_id: log.organization_id,
      lead_id: log.lead_id,
      agent_id: log.agent_id,
      call_id: log.smartflo_call_id, // Using smartflo_call_id for backward compatibility
      calling_platform: (log.calling_platform as CallingPlatform) || 'tata_tele', // Default to tata_tele for old records
      call_type: log.call_type as UnifiedCallLog['call_type'],
      caller_number: log.caller_number,
      called_number: log.called_number,
      call_status: log.call_status as UnifiedCallLog['call_status'],
      call_duration: log.call_duration ?? 0,
      call_start_time: log.call_start_time,
      call_end_time: log.call_end_time,
      recording_url: log.recording_url,
      call_outcome: (log.call_outcome as UnifiedCallLog['call_outcome']) ?? null,
      notes: log.notes,
      created_at: log.created_at ?? new Date().toISOString(),
      leads: log.leads ?? undefined,
      users: log.users ?? undefined
    }));
  } catch (error) {
    console.error('Error in getCallLogs adapter:', error);
    return [];
  }
}

/**
 * Unified API for getting available agents across different platforms
 */
export async function getAvailableAgents(
  organizationToken: string
): Promise<UnifiedAgent[]> {
  try {
    // Get organization ID from token
    const { data: organization, error: orgError } = await supabase
      .from('users')
      .select('id')
      .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
      .eq('role', 'organization')
      .single();

    if (orgError || !organization) {
      return [];
    }

    // Detect platform
    const platform = await detectCallingPlatform(organization.id);

    if (!platform) {
      return [];
    }

    // Route to appropriate platform
    if (platform === 'tata_tele') {
      const agents = await tataTeleAPI.getAvailableAgents(organizationToken);
      return agents.map((agent: TataTeleAgent): UnifiedAgent => ({
        agent_id: agent.agent_id,
        agent_name: agent.agent_name,
        agent_phone: agent.agent_phone,
        is_available: agent.is_available,
        last_seen: agent.last_seen,
        current_call_id: agent.current_call_id
      }));
    } else if (platform === 'callerdesk') {
      const agents = await callerdeskAPI.getAvailableAgents(organizationToken);
      return agents.map((agent: CallerDeskAgent): UnifiedAgent => ({
        agent_id: agent.agent_id,
        agent_name: agent.agent_name,
        agent_phone: agent.agent_phone,
        is_available: agent.is_available,
        last_seen: agent.last_seen,
        current_call_id: agent.current_call_id
      }));
    }

    return [];
  } catch (error) {
    console.error('Error in getAvailableAgents adapter:', error);
    return [];
  }
}

/**
 * Unified API for updating call outcome
 */
export async function updateCallOutcome(
  callId: string,
  outcome: UnifiedCallLog['call_outcome'],
  notes?: string
): Promise<boolean> {
  try {
    // Get call log to determine platform
    const { data: callLog, error: logError } = await supabase
      .from('call_logs')
      .select('calling_platform')
      .eq('id', callId)
      .single();

    if (logError || !callLog) {
      return false;
    }

    const platform = callLog.calling_platform || 'tata_tele';

    // Route to appropriate platform
    if (platform === 'tata_tele') {
      return await tataTeleAPI.updateCallOutcome(callId, { outcome, notes });
    } else if (platform === 'callerdesk') {
      return await callerdeskAPI.updateCallOutcome(callId, { outcome, notes });
    }

    return false;
  } catch (error) {
    console.error('Error in updateCallOutcome adapter:', error);
    return false;
  }
}


// CallerDesk Service
// This service handles API calls and webhook processing for CallerDesk integration

import { supabase } from '../config/database.js';
import {
  CallerDeskConfig,
  CallerDeskWebhookPayload,
  CallInitiationRequest,
  CallInitiationResponse,
  CallLog,
  AgentAvailability,
  CallRoutingResponse,
  CallerDeskGroup,
  CallerDeskGroupDetails
} from '../types/callerdesk.js';
import { notifyNewLeadToOrganization } from './notificationService.js';
import { CrmUserProfile } from '../types/user.js';

const CALLERDESK_IST_OFFSET = '+05:30';

export class CallerDeskService {
  /** Socket.IO instance for real-time events */
  private static io: { emit: (event: string, ...args: unknown[]) => void } | null = null;

  /**
   * Set Socket.IO instance for emitting real-time events
   */
  static setSocketIO(socketIO: unknown): void {
    this.io = socketIO as { emit: (event: string, ...args: unknown[]) => void };
  }

  /**
   * Get CallerDesk API base URL
   * Can be configured via CALLERDESK_API_BASE_URL environment variable
   * Default: https://app.callerdesk.io/api
   */
  static getBaseUrl(): string {
    // Allow override via environment variable
    const envUrl = process.env.CALLERDESK_API_BASE_URL;
    if (envUrl) {
      return envUrl;
    }
    // Default CallerDesk API URL
    return 'https://app.callerdesk.io/api';
  }

  /**
   * Get CallerDesk configuration for an organization
   */
  static async getOrganizationConfig(organizationId: string): Promise<CallerDeskConfig | null> {
    try {

      // Try with calling_platform filter first
      let { data, error } = await supabase
        .from('organization_tata_tele_config')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .eq('calling_platform', 'callerdesk')
        .maybeSingle();

      // If that fails with PGRST205 (column doesn't exist), try without calling_platform filter
      if (error && error.code === 'PGRST205') {
        const fallbackResult = await supabase
          .from('organization_tata_tele_config')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .not('integration_key', 'is', null)
          .maybeSingle();

        data = fallbackResult.data;
        error = fallbackResult.error;
      }

      if (error) {
        // Handle table not found or no rows gracefully
        if (error.code === 'PGRST205' || error.code === 'PGRST116') {
          return null;
        }

        // Handle network/connection errors
        if (error.message && error.message.includes('fetch failed')) {
          console.error('❌ [CallerDeskService] Database connection error (fetch failed). This might be a network issue or Supabase configuration problem.');
          console.error('   Error details:', {
            message: error.message,
            details: error.details,
            hint: error.hint
          });
          // Return null instead of throwing to allow graceful degradation
          return null;
        }

        console.error('❌ [CallerDeskService] Error fetching CallerDesk config:', {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint
        });
        return null;
      }

      if (!data) {
        return null;
      }

      // Map unified table fields to CallerDeskConfig interface
      return {
        api_key: data.smartflo_api_key, // Map smartflo_api_key to api_key
        api_secret: data.smartflo_api_secret, // Map smartflo_api_secret to api_secret
        integration_key: data.integration_key,
        login_id: data.login_id,
        account_id: data.smartflo_account_id, // Map smartflo_account_id to account_id
        phone_number: data.smartflo_phone_number, // Map smartflo_phone_number to phone_number
        is_active: data.is_active
      };
    } catch (error: unknown) {
      // Handle unexpected errors (network issues, timeouts, etc.)
      const err = error as { message?: string; stack?: string; name?: string; cause?: unknown };
      console.error('💥 [CallerDeskService] Unexpected error in getOrganizationConfig:', {
        message: err?.message || 'Unknown error',
        stack: err?.stack,
        name: err?.name,
        cause: err?.cause
      });

      // If it's a network error, log it but don't crash
      if (String(err?.message).includes('fetch failed') || err?.name === 'TypeError') {
        console.error('   This appears to be a network/connection issue. Please check:');
        console.error('   1. Supabase URL is correct in environment variables');
        console.error('   2. Network connectivity to Supabase');
        console.error('   3. Supabase service is running and accessible');
      }

      return null;
    }
  }

  /**
   * Get list of groups from CallerDesk
   */
  static async getGroupList(organizationId: string): Promise<CallerDeskGroup[]> {
    try {
      const config = await this.getOrganizationConfig(organizationId);
      if (!config || !config.api_key) return [];

      const url = `${this.getBaseUrl()}/getgrouplist_v2?authcode=${encodeURIComponent(config.api_key)}`;
      const response = await fetch(url);
      const data = await response.json();

      if (data && data.type === 'success' && Array.isArray(data.data)) {
        return data.data;
      }
      return [];
    } catch (error) {
      console.error('❌ [CallerDeskService] Error fetching group list:', error);
      return [];
    }
  }

  /**
   * Get group details (including members) by ID
   */
  static async getGroupDetails(organizationId: string, groupId: string): Promise<CallerDeskGroupDetails | null> {
    try {
      const config = await this.getOrganizationConfig(organizationId);
      if (!config || !config.api_key) return null;

      const url = `${this.getBaseUrl()}/getgroupbyid_v2?authcode=${encodeURIComponent(config.api_key)}&group_id=${encodeURIComponent(groupId)}`;
      const response = await fetch(url);
      const data = await response.json();

      if (data && data.type === 'success' && data.data) {
        return data.data;
      }
      return null;
    } catch (error) {
      console.error('❌ [CallerDeskService] Error fetching group details:', error);
      return null;
    }
  }

  /**
   * Test connection with CallerDesk API
   */
  static async testConnection(params: {
    organizationToken: string;
    apiKey: string;
    apiSecret: string;
    integrationKey: string;
    accountId: string;
  }): Promise<{ success: boolean; message: string }> {
    try {

      // Test the API credentials using update-working-status-v2 endpoint
      const callerDeskUrl = `${this.getBaseUrl()}/update-working-status-v2?authcode=${encodeURIComponent(params.apiKey)}&member_name=testuser&member_num=9999999999&direction=IVR&working_status=${encodeURIComponent('Login')}`;

      const response = await fetch(callerDeskUrl, {
        method: 'GET'
      });

      const responseText = await response.text();
      let responseData;

      try {
        responseData = JSON.parse(responseText);
      } catch {
        console.error('❌ [CallerDeskService] Failed to parse response:', responseText);
        return {
          success: false,
          message: 'Invalid response from CallerDesk API'
        };
      }

      // Validate response
      if (response.ok && responseData.type === 'success') {
        return {
          success: true,
          message: 'CallerDesk API credentials are valid'
        };
      } else {
        const errorMessage = responseData.message || response.statusText || 'Invalid credentials';
        return {
          success: false,
          message: `API test failed: ${errorMessage}`
        };
      }
    } catch (error) {
      console.error('❌ [CallerDeskService] CallerDesk connection test error:', error);
      return {
        success: false,
        message: `Failed to connect to CallerDesk API: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Get available agents for call routing
   */
  static async getAvailableAgents(organizationId: string): Promise<AgentAvailability[]> {
    try {

      // First, get agents with current_call_id set and clear stale ones
      const { data: busyAgents, error: busyError } = await supabase
        .from('users')
        .select('id, current_call_id')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .not('current_call_id', 'is', null);

      if (!busyError && busyAgents && busyAgents.length > 0) {

        // Check if these calls are actually completed/ended
        for (const agent of busyAgents) {
          const { data: callLog, error: logError } = await supabase
            .from('call_logs')
            .select('call_status, call_end_time, created_at')
            .eq('smartflo_call_id', agent.current_call_id)
            .eq('calling_platform', 'callerdesk')
            .single();

          if (logError) {
            console.error(' [CallerDeskService] Error fetching call log:', logError);
          }

          const hasEnded = callLog && callLog.call_status &&
            ['completed', 'failed', 'busy', 'no_answer', 'missed'].includes(callLog.call_status);

          const hasEndTime = callLog && callLog.call_end_time;

          const isOld = callLog && callLog.created_at &&
            (Date.now() - new Date(callLog.created_at).getTime() > 5 * 60 * 1000);

          const shouldClear = !callLog || hasEnded || hasEndTime || isOld;

          if (shouldClear) {
            await supabase
              .from('users')
              .update({ current_call_id: null })
              .eq('id', agent.id);
          }
        }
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

      // Get full agent details
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('id, name, phone')
        .eq('id', selectedAgent.agent_id)
        .single();

      if (agentError || !agentData) {
        return {
          success: false,
          agentId: null,
          agentName: null,
          agentNumber: null,
          message: 'Agent data not found',
          error: 'AGENT_NOT_FOUND'
        };
      }

      // Mark agent as busy
      await supabase
        .from('users')
        .update({ current_call_id: callId })
        .eq('id', selectedAgent.agent_id);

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
   * Initiate outbound call using CallerDesk API
   */
  static async initiateOutboundCall(request: CallInitiationRequest): Promise<CallInitiationResponse> {
    try {

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .or(`organization_token.eq.${request.organizationToken},callerdesk_token.eq.${request.organizationToken}`)
        .eq('role', 'organization')
        .maybeSingle();

      if (orgError || !organization) {
        console.error('❌ [CallerDeskService] Organization not found');
        return {
          success: false,
          callId: '',
          message: 'Organization not found',
          error: 'ORGANIZATION_NOT_FOUND'
        };
      }

      // Get CallerDesk configuration
      const config = await this.getOrganizationConfig(organization.id);
      if (!config) {
        console.error('❌ [CallerDeskService] CallerDesk configuration not found for organization:', organization.id);
        console.error('   Please ensure:');
        console.error('   1. CallerDesk is configured in /integrations/callerdesk');
        console.error('   2. Configuration has is_active = true');
        console.error('   3. calling_platform is set to "callerdesk"');
        console.error('   4. Database connection is working properly');
        return {
          success: false,
          callId: '',
          message: 'CallerDesk configuration not found. Please configure CallerDesk in the integrations page and ensure the database connection is working.',
          error: 'CONFIG_NOT_FOUND'
        };
      }

      // Get agent details from users table
      let agentExtension: string | null = null;
      let agentDataQuery = await supabase
        .from('users')
        .select('id, name, phone, is_available_for_calls, current_call_id, callerdesk_extension')
        .eq('id', request.agentId)
        .maybeSingle();

      // Fallback: If not found by ID, try searching by phone number if provided in request
      if ((agentDataQuery.error || !agentDataQuery.data) && request.agentNumber) {
        const normalizedSearchPhone = request.agentNumber.replace(/[^\d]/g, '').slice(-10);
        agentDataQuery = await supabase
          .from('users')
          .select('id, name, phone, is_available_for_calls, current_call_id, callerdesk_extension')
          .ilike('phone', `%${normalizedSearchPhone}%`)
          .maybeSingle();
      }

      if (agentDataQuery.error || !agentDataQuery.data) {
        console.error(`❌ [CallerDeskService] Agent not found for ID: "${request.agentId}" or phone: "${request.agentNumber}"`, agentDataQuery.error || 'No data');
        return {
          success: false,
          callId: '',
          message: `Agent not found. Please ensure your phone number is correctly set in your profile.`,
          error: 'AGENT_NOT_FOUND'
        };
      }

      const agentData = agentDataQuery.data as {
        id: string;
        name: string;
        phone: string | null;
        is_available_for_calls: boolean;
        current_call_id: string | null;
        callerdesk_extension?: string | null;
      };
      agentExtension = agentData.callerdesk_extension ?? null;

      // Check if agent has a current call that might be stale
      if (agentData.current_call_id) {
        // Check if the call is actually still active
        const { data: callLog } = await supabase
          .from('call_logs')
          .select('call_status, call_end_time, created_at')
          .eq('smartflo_call_id', agentData.current_call_id)
          .eq('calling_platform', 'callerdesk')
          .maybeSingle();

        const isStale = !callLog ||
          (callLog.call_status && ['completed', 'failed', 'busy', 'no_answer', 'missed'].includes(callLog.call_status)) ||
          callLog.call_end_time ||
          (callLog.created_at && (Date.now() - new Date(callLog.created_at).getTime() > 5 * 60 * 1000));

        if (isStale) {
          // Clear stale current_call_id
          await supabase
            .from('users')
            .update({ current_call_id: null })
            .eq('id', agentData.id);
          agentData.current_call_id = null;
        } else {
          // If not stale, we still allow the call because the agent might be trying to bypass a stuck state
        }
      }

      // For CallerDesk: Check if agent is assigned to the lead
      // If assigned, allow the call even if not marked as globally available
      let shouldAutoEnableAvailability = false;
      if (!agentData.is_available_for_calls && request.leadId) {
        const { data: leadData } = await supabase
          .from('leads')
          .select('assigned_to')
          .eq('id', request.leadId)
          .single();

        if (leadData && leadData.assigned_to === request.agentId) {
          shouldAutoEnableAvailability = true;
        }
      }

      // Priority: Allow bypass for test calls (explicitly requested)
      const bypassCheck = request.bypassAvailability === true;

      // If agent is not available and not bypass, return error
      if (!agentData.is_available_for_calls && !shouldAutoEnableAvailability && !bypassCheck) {
        console.warn(`⚠️ [CallerDeskService] Call blocked: Agent ${request.agentId} is offline and bypassAvailability is false.`);
        return {
          success: false,
          callId: '',
          message: 'Agent is not marked as available for calls. Please go online or enable "Available for calls" status.',
          error: 'AGENT_NOT_AVAILABLE'
        };
      }

      // Auto-enable availability if agent is assigned to the lead or if it's a test to be helpful
      if (shouldAutoEnableAvailability || bypassCheck) {
        console.log(`🔄 [CallerDeskService] Auto-enabling availability for agent ${request.agentId} (Bypass/Assignment)`);
        await supabase
          .from('users')
          .update({ is_available_for_calls: true })
          .eq('id', request.agentId);
        agentData.is_available_for_calls = true;
      }

      // Generate call ID
      const callId = `cd_outbound_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Prepare agent details for CallerDesk API
      const memberName = agentData.name.replace(/\s+/g, '').toLowerCase();

      // NEW LOGIC BASED ON USER INPUT:
      // 1. phone field in DB is the agent mobile number used for calling.
      // 2. extension field in DB is the deskphone number (virtual number).
      // 3. Some agents have intercom (starts with *).

      let deskphoneValue = config.phone_number?.replace(/[^\d]/g, '') || '';
      const rawStoredExt = agentData.callerdesk_extension ? String(agentData.callerdesk_extension).trim() : '';

      // If the stored extension is a 10/11 digit number, it's actually the deskphone (as user said).
      if (rawStoredExt.length >= 10 && !rawStoredExt.startsWith('*')) {
        if (!deskphoneValue) {
          deskphoneValue = rawStoredExt.replace(/[^\d]/g, '');
        }
      }

      // Determine the 'from' identifier (Agent identifier)
      let fromValue = '';

      // Priority 1: Intercom (starts with *)
      if (rawStoredExt.startsWith('*')) {
        fromValue = rawStoredExt;
      }

      // Priority 2: Mobile number from phone column
      if (!fromValue) {
        let mobile = request.agentNumber?.trim() || agentData.phone?.trim() || '';
        mobile = mobile.replace(/\s+/g, '');
        if (mobile.startsWith('+91')) mobile = mobile.replace('+91', '');
        if (mobile.startsWith('0')) mobile = mobile.slice(1);
        mobile = mobile.replace(/[^\d]/g, '');

        if (mobile.length > 10) mobile = mobile.slice(-10);

        if (mobile.length === 10) {
          fromValue = mobile;
        }
      }

      // Priority 3: Member ID from extension field (if it's a short numeric ID but not an intercom)
      if (!fromValue && rawStoredExt && !rawStoredExt.startsWith('*') && rawStoredExt.length < 10 && /^\d+$/.test(rawStoredExt)) {
        fromValue = rawStoredExt;
      }

      if (!fromValue) {
        console.error('❌ [CallerDeskService] No valid agent number or extension available for CallerDesk');
        return {
          success: false,
          callId: '',
          message: 'Agent number or extension is not configured correctly for CallerDesk. Please check your phone number or extension in your profile.',
          error: 'AGENT_NUMBER_MISSING'
        };
      }

      // Normalize lead/customer phone number
      const providedCustomerNumber = request.customerNumber?.trim() || '';
      let normalizedTo = providedCustomerNumber || request.phoneNumber?.trim() || '';
      normalizedTo = normalizedTo.replace(/\s+/g, '');
      if (normalizedTo.startsWith('+91')) normalizedTo = normalizedTo.replace('+91', '');
      if (normalizedTo.startsWith('0')) normalizedTo = normalizedTo.slice(1);
      normalizedTo = normalizedTo.replace(/[^\d]/g, '');
      if (normalizedTo.length > 10) {
        normalizedTo = normalizedTo.slice(-10);
      }
      if (normalizedTo.length !== 10) {
        console.error('❌ [CallerDeskService] Lead phone number is invalid for CallerDesk:', normalizedTo);
        return {
          success: false,
          callId: '',
          message: 'Lead phone number is invalid. Please provide a valid 10-digit mobile number.',
          error: 'LEAD_NUMBER_INVALID'
        };
      }

      const callFromDid = (request.callFromDid ?? '1').toString().trim() || '1';

      const callerDeskRequest = {
        from: fromValue,
        to: normalizedTo,
        integration_key: config.integration_key,
        login_id: config.login_id || '0',
        account_id: config.account_id,
        call_from_did: callFromDid
      };

      const workingStatus = 'Login';

      // Priority 1: v4 with member_id (Newer, more reliable)
      let memberId = request.memberId;

      // Auto-detect memberId from extension if not provided
      if (!memberId && agentData.callerdesk_extension) {
        const potentialMemberId = String(agentData.callerdesk_extension).trim();
        // Assume member IDs are typically 4-7 digits, unlike phone numbers or deskphones
        if (/^\d{4,7}$/.test(potentialMemberId) && potentialMemberId.length < 10) {
          memberId = potentialMemberId;
        }
      }

      // Step 1: Set agent login status using the exact identifier we will dial with
      const statusMemberNum = fromValue;
      const statusUrl = `${this.getBaseUrl()}/update-working-status-v2?authcode=${encodeURIComponent(config.api_key)}&member_name=${encodeURIComponent(memberName)}&member_num=${encodeURIComponent(statusMemberNum)}&direction=IVR&working_status=${encodeURIComponent(workingStatus)}`;

      const statusResponse = await fetch(statusUrl, {
        method: 'GET'
      });

      const statusResponseText = await statusResponse.text();
      let statusResponseData;

      try {
        statusResponseData = JSON.parse(statusResponseText);
      } catch {
        console.error('❌ [CallerDeskService] Failed to parse status response:', statusResponseText);
        return {
          success: false,
          callId: '',
          message: 'Invalid response from CallerDesk API (status update)',
          error: 'INVALID_RESPONSE'
        };
      }

      if (statusResponseData.type !== 'success') {
        const errorMessage = statusResponseData.message || 'Failed to update agent status';
        console.error('❌ [CallerDeskService] Status update error:', errorMessage);
        console.error('   Agent details used:', {
          memberName: memberName,
          memberNum: statusMemberNum,
          originalPhone: agentData.phone
        });

        // Provide more helpful error messages
        let userFriendlyMessage = errorMessage;
        if (errorMessage.toLowerCase().includes('agent number') || errorMessage.toLowerCase().includes('not available in account')) {
          // Check if it's the virtual number being used as agent number
          const deskphoneRaw = deskphoneValue;
          const deskphoneNormalized = (deskphoneRaw.length > 10 && deskphoneRaw.startsWith('91')) ? deskphoneRaw.substring(2) : deskphoneRaw;

          if (fromValue === deskphoneNormalized || fromValue === deskphoneRaw) {
            userFriendlyMessage = `Agent number mismatch: You are using the organization's virtual number (${fromValue}) as the agent's identifier. Please update the agent's phone number or extension in their CRM profile to their own mobile number or a registered CallerDesk extension.`;
          } else {
            userFriendlyMessage = `Agent number (${fromValue}) is not registered in CallerDesk. Please register this number or extension in your CallerDesk account. Also, ensure you haven't used your organization's virtual number (DID) as your agent identifier.`;
          }
        }

        return {
          success: false,
          callId: '',
          message: userFriendlyMessage,
          error: 'CALLERDESK_API_ERROR'
        };
      }

      // Step 2: Actually initiate the call by dialing the destination number
      // CallerDesk uses click_to_call_v2 endpoint for outbound calls
      // Format phone numbers (remove any non-digit characters except +)
      // Format phone numbers (remove any non-digit characters except + for destination, but CallerDesk usually wants 10 digits for deskphone)
      const destinationNumber = normalizedTo;
      const agentNumber = fromValue;

      let deskphone = deskphoneValue;
      // CallerDesk deskphone parameter handling
      // 1. If starts with 91 and length > 10, strip 91
      if (deskphone.length > 10 && deskphone.startsWith('91')) {
        deskphone = deskphone.substring(2);
      }
      // 2. If starts with 0 and length == 11, strip leading 0 to get 10 digits
      else if (deskphone.length === 11 && deskphone.startsWith('0')) {
        console.log(`ℹ️ [CallerDeskService] Stripping leading 0 from 11-digit deskphone: ${deskphone}`);
        deskphone = deskphone.substring(1);
      }

      const baseUrl = this.getBaseUrl();

      if (!deskphone) {
        console.error('❌ [CallerDeskService] deskphone (virtual number) is not configured.');
        return {
          success: false,
          callId: '',
          message: 'CallerDesk Virtual Number (Deskphone) is not configured. Please add your Virtual Number in the CallerDesk integration settings.',
          error: 'CONFIG_ERROR'
        };
      }

      // Broad range of formatting attempts for maximum compatibility
      const makeCallUrls: (string | null)[] = [
        // 1. V4 with Member ID & Original Deskphone (Entered by user, e.g. 080...)
        memberId ? `${baseUrl}/click_to_call_v4?authcode=${encodeURIComponent(config.api_key)}&calling_party_b=${encodeURIComponent(destinationNumber)}&deskphone=${encodeURIComponent(deskphoneValue)}&call_from_did=1&member_id=${encodeURIComponent(memberId)}` : null,

        // 2. V4 with Member ID & Normalized Deskphone (10 digits)
        memberId ? `${baseUrl}/click_to_call_v4?authcode=${encodeURIComponent(config.api_key)}&calling_party_b=${encodeURIComponent(destinationNumber)}&deskphone=${encodeURIComponent(deskphone)}&call_from_did=1&member_id=${encodeURIComponent(memberId)}` : null,

        // 3. V2 with Calling Party A/B & Original Deskphone
        `${baseUrl}/click_to_call_v2?authcode=${encodeURIComponent(config.api_key)}&calling_party_a=${encodeURIComponent(agentNumber)}&calling_party_b=${encodeURIComponent(destinationNumber)}&deskphone=${encodeURIComponent(deskphoneValue)}&call_from_did=${encodeURIComponent(callFromDid)}`,

        // 4. V2 with Calling Party A/B & Normalized Deskphone
        `${baseUrl}/click_to_call_v2?authcode=${encodeURIComponent(config.api_key)}&calling_party_a=${encodeURIComponent(agentNumber)}&calling_party_b=${encodeURIComponent(destinationNumber)}&deskphone=${encodeURIComponent(deskphone)}&call_from_did=${encodeURIComponent(callFromDid)}`,

        // 5. V2 with 91 Prefix & Original Deskphone
        `${baseUrl}/click_to_call_v2?authcode=${encodeURIComponent(config.api_key)}&calling_party_a=${encodeURIComponent(`91${agentNumber}`)}&calling_party_b=${encodeURIComponent(`91${destinationNumber}`)}&deskphone=${encodeURIComponent(deskphoneValue)}&call_from_did=${encodeURIComponent(callFromDid)}`,

        // 6. Generic Fallbacks
        `${baseUrl}/click_to_call_v2?authcode=${encodeURIComponent(config.api_key)}&member_num=${encodeURIComponent(agentNumber)}&calling_party_b=${encodeURIComponent(destinationNumber)}&deskphone=${encodeURIComponent(deskphone)}&call_from_did=${encodeURIComponent(callFromDid)}`,
        `${baseUrl}/click_to_call_v2?authcode=${encodeURIComponent(config.api_key)}&member_name=${encodeURIComponent(memberName)}&member_num=${encodeURIComponent(agentNumber)}&destination_number=${encodeURIComponent(destinationNumber)}&deskphone=${encodeURIComponent(deskphone)}&call_from_did=${encodeURIComponent(callFromDid)}`
      ];

      const validMakeCallUrls = makeCallUrls.filter(Boolean) as string[];

      let apiCallId = callId;
      let callResponseData = null;
      let callSuccess = false;
      let lastErrorMessage = '';

      // Try each endpoint until one works
      for (let i = 0; i < validMakeCallUrls.length; i++) {
        const callUrl = validMakeCallUrls[i];
        if (!callUrl) {
          console.warn(
            `⚠️ [CallerDeskService] Skipping empty call URL for method ${i + 1}`
          );
          continue;
        }

        try {
          const callResponse = await fetch(callUrl, {
            method: 'GET'
          });

          const callResponseText = await callResponse.text();

          try {
            callResponseData = JSON.parse(callResponseText);

            if (callResponse.ok && callResponseData.type === 'success') {
              // Extract call ID from response
              // Prioritize call_id, then id, then CallId, then fallback to our generated callId
              apiCallId = callResponseData.call_id || callResponseData.id || callResponseData.CallId || callId;
              callSuccess = true;
              break;
            } else if (callResponseData.type === 'error' || callResponseData.error) {
              const msg = callResponseData.message || callResponseData.error;
              lastErrorMessage = msg;
              console.warn(`⚠️ [CallerDeskService] Method ${i + 1} failed:`, msg);
              // Continue to next method
              continue;
            }
          } catch {
            console.warn(`⚠️ [CallerDeskService] Method ${i + 1} returned non-JSON response:`, callResponseText);
            lastErrorMessage = 'Non-JSON response from API';
            // Continue to next method
            continue;
          }
        } catch (error) {
          const errText = error instanceof Error ? error.message : String(error);
          lastErrorMessage = `Network request failed: ${errText}`;
          console.warn(`⚠️ [CallerDeskService] Method ${i + 1} request failed:`, error);
          // Continue to next method
          continue;
        }
      }

      // If all methods failed, return error
      if (!callSuccess) {
        console.error('❌ [CallerDeskService] All call initiation methods failed');
        console.error(`   Base URL used: ${baseUrl}`);
        console.error(`   Endpoints tried: ${makeCallUrls.length}`);
        console.error(`   Last response:`, callResponseData);
        return {
          success: false,
          callId: '',
          message: `Failed to initiate call. reason: ${lastErrorMessage || 'Unknown error from CallerDesk API'}`,
          error: 'CALLERDESK_API_ERROR'
        };
      }

      // Create call log entry
      const callLogData = {
        organization_id: organization.id,
        lead_id: request.leadId || null,
        agent_id: request.agentId,
        smartflo_call_id: apiCallId, // Using smartflo_call_id for backward compatibility
        calling_platform: 'callerdesk',
        call_type: 'outbound',
        caller_number: agentData.phone,
        called_number: request.phoneNumber,
        call_status: 'initiated',
        call_duration: 0,
        call_start_time: new Date().toISOString(),
        call_end_time: null,
        recording_url: null,
        call_outcome: null,
        notes: null
      };

      const { error: logError } = await supabase
        .from('call_logs')
        .insert(callLogData);

      if (logError) {
        console.error('❌ [CallerDeskService] Error creating call log:', logError);
      }

      // Mark agent as busy
      await supabase
        .from('users')
        .update({ current_call_id: apiCallId })
        .eq('id', request.agentId);

      // Update lead call count if leadId provided
      if (request.leadId) {
        try {
          // Try RPC function first, fallback to direct update if it doesn't exist
          const { error: rpcError } = await supabase.rpc('increment_lead_call_count', { lead_id: request.leadId });

          if (rpcError) {
            // Fallback: Direct update if RPC function doesn't exist
            const { data: leadData } = await supabase
              .from('leads')
              .select('call_count')
              .eq('id', request.leadId)
              .single();

            if (leadData) {
              await supabase
                .from('leads')
                .update({
                  call_count: (leadData.call_count || 0) + 1,
                  last_call_time: new Date().toISOString()
                })
                .eq('id', request.leadId);
            }
          }
        } catch (error) {
          console.error('⚠️ [CallerDeskService] Error updating lead call count:', error);
          // Don't fail the call initiation if call count update fails
        }
      }

      return {
        success: true,
        callId: apiCallId,
        message: 'Call initiated successfully'
      };
    } catch (error) {
      console.error('💥 [CallerDeskService] Error initiating call:', error);
      return {
        success: false,
        callId: '',
        message: error instanceof Error ? error.message : 'Failed to initiate call',
        error: 'INTERNAL_ERROR'
      };
    }
  }

  /**
   * Process incoming webhook from CallerDesk
   */
  static async processWebhook(payload: CallerDeskWebhookPayload, organizationId: string): Promise<void> {
    try {

      // Helper function for cleaning phone numbers
      const clean = (v: string | null) => (v ? v.replace(/\D/g, '').slice(-10) : '');

      // Get CallerDesk config for this organization
      const { data: config, error: configError } = await supabase
        .from('organization_tata_tele_config')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('calling_platform', 'callerdesk')
        .eq('is_active', true)
        .maybeSingle();

      if (configError) {
        console.error('❌ [CallerDeskService] Error fetching CallerDesk config:', configError);
      }

      // Normalize Payload Fields (Handle both PascalCase and snake_case)
      const rawDirection = (payload.Direction || payload.direction || '').toUpperCase();
      const callId = payload.CallSid || payload.call_id;
      const statusRaw = (payload.Status || payload.status || '').toLowerCase();

      // Ensure strings for numbers
      const sourceNum = payload.SourceNumber ? String(payload.SourceNumber) : payload.from_number;
      const destNum = payload.DestinationNumber ? String(payload.DestinationNumber) : payload.to_number;
      const dialWhomNum = payload.DialWhomNumber ? String(payload.DialWhomNumber) : (payload.dial_whom_number || payload.agent_number);

      const recordingUrl = payload.CallRecordingUrl || payload.recording_url;
      const durationVal = payload.CallDuration || payload.duration;
      const startTimeVal = payload.StartTime || payload.start_time;
      const endTimeVal = payload.EndTime || payload.end_time;

      // Determine call type based on Direction field as per user rules:
      // IVR -> INBOUND
      // WEBOBD -> OUTBOUND
      let callType: 'inbound' | 'outbound';
      let customerPhone: string | null = null;
      let agentPhoneToMatch: string | null = null;

      // Official Mapping Logic
      if (rawDirection === 'IVR' || rawDirection === 'INBOUND') {
        callType = 'inbound';
        customerPhone = sourceNum || null; // Customer calls in
        agentPhoneToMatch = dialWhomNum || null;
      } else if (rawDirection === 'WEBOBD') {
        callType = 'outbound';
        // Observed for WEBOBD: SourceNumber is Lead (Customer), DialWhom/Dest is Agent
        customerPhone = sourceNum || null;
        agentPhoneToMatch = dialWhomNum || destNum || null;
      } else {
        // Default to outbound fallback for other directions (e.g., 'OUTBOUND')
        callType = 'outbound';
        customerPhone = destNum || null;
        agentPhoneToMatch = dialWhomNum || sourceNum || null;
      }

      const isOutbound = callType === 'outbound';

      // --- FILTER LOGIC: Empty status and '0' phone numbers ---
      if (!statusRaw) {
        return; // Status and status are both empty
      }

      if (sourceNum === '0' || destNum === '0' || customerPhone === '0' || dialWhomNum === '0') {
        return; // Ignore '0' phone number results
      }

      // --- FILTER LOGIC: Ignore Leg A (Deskphone -> Agent) logs ---
      // We also check for short numbers (extensions) which are handled by Leg A filter below.
      const deskphoneRaw = config?.phone_number?.replace(/[^\d]/g, '') || '';
      const deskphoneNormalized = (deskphoneRaw.length > 10 && deskphoneRaw.startsWith('91')) ? deskphoneRaw.substring(2) : deskphoneRaw;
      const cleanCustomer = clean(customerPhone);

      // 1. If customer phone matches deskphone, it's Leg A (System -> Agent)
      if (isOutbound && customerPhone && (cleanCustomer === deskphoneNormalized || cleanCustomer === deskphoneRaw)) {
        return;
      }

      // 2. If the resolved "customer" number is short (likely an internal extension), ignore this webhook.
      if (customerPhone && customerPhone.replace(/\D/g, '').length < 10) {
        return;
      }

      if (isOutbound) {
      } else {
      }

      // 3. Validate agent phone: if present, must be a valid 10+ digit number (not an extension)
      if (agentPhoneToMatch && agentPhoneToMatch !== '0') {
        const cleanAgentValidation = clean(agentPhoneToMatch);
        if (cleanAgentValidation.length > 0 && cleanAgentValidation.length < 10) {
          return;
        }
      }

      // 4. Customer and agent phone numbers must be different
      const cleanAgentForDupeCheck = clean(agentPhoneToMatch);
      if (cleanCustomer && cleanAgentForDupeCheck
        && cleanCustomer.length >= 10 && cleanAgentForDupeCheck.length >= 10
        && cleanCustomer === cleanAgentForDupeCheck) {
        console.warn(`⚠️ [CallerDeskService] Customer and agent have the same number: "${cleanCustomer}". Discarding webhook.`);
        return;
      }

      // Validate required fields
      if (!callId) {
        console.error('❌ [CallerDeskService] Missing call_id (or CallSid) in webhook payload');
        throw new Error('Missing call_id in webhook payload');
      }

      if (!['IVR', 'WEBOBD', 'INBOUND', 'OUTBOUND'].includes(rawDirection)) {
        console.warn(`⚠️ [CallerDeskService] Unknown direction in payload: ${rawDirection}. Classified as ${callType}.`);
      }

      // Determine call status
      let callStatus: CallLog['call_status'] = 'initiated';

      if (statusRaw.includes('cancel') || statusRaw === 'cancel-agent') {
        callStatus = 'missed';
      } else if (statusRaw === 'answered' || payload.answer_time) {
        callStatus = 'answered';
      } else if (statusRaw === 'completed' || statusRaw === 'ended' || endTimeVal) {
        callStatus = 'completed';
      } else if (statusRaw === 'no_answer' || statusRaw === 'no-answer') {
        callStatus = 'no_answer';
      } else if (statusRaw === 'busy') {
        callStatus = 'busy';
      } else if (statusRaw === 'failed' || statusRaw === 'failure') {
        callStatus = 'failed';
      } else if (statusRaw === 'missed') {
        callStatus = 'missed';
      } else if (statusRaw === 'ringing' || statusRaw === 'ring') {
        callStatus = 'ringing';
      } else if (statusRaw.includes('initiat') || statusRaw.includes('dial')) {
        callStatus = 'initiated';
      }

      // Find existing call log or create new one
      const { data: existingCall, error: findError } = await supabase
        .from('call_logs')
        .select('*')
        .eq('smartflo_call_id', callId)
        .eq('calling_platform', 'callerdesk')
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (findError && findError.code !== 'PGRST116') {
        console.error('❌ [CallerDeskService] Error finding existing call log:', findError);
        throw findError;
      }

      let matchedExistingCall = existingCall;
      // If no match by smartflo_call_id, try to find a matching 'initiated' call within a time window
      if (!matchedExistingCall && callType === 'outbound') {
        const normalizedStartTime = this.normalizeTimestamp(startTimeVal);
        const baseTime = normalizedStartTime ? new Date(normalizedStartTime) : new Date();
        const windowStart = new Date(baseTime.getTime() - 5 * 60 * 1000).toISOString(); // 5 minutes ago
        const agentNumClean = clean(dialWhomNum || agentPhoneToMatch);
        const customerNumClean = clean(customerPhone);

        const { data: recentCalls } = await supabase
          .from('call_logs')
          .select('id, smartflo_call_id, caller_number, called_number, call_start_time, call_status, agent_id')
          .eq('organization_id', organizationId)
          .eq('calling_platform', 'callerdesk')
          .eq('call_type', 'outbound')
          .gte('call_start_time', windowStart)
          .order('call_start_time', { ascending: false })
          .limit(15); // Limit search to recent calls

        if (recentCalls && recentCalls.length > 0) {
          const found = recentCalls.find(rc => {
            const rcCaller = clean(rc.caller_number as string | null);
            const rcCalled = clean(rc.called_number as string | null);
            // Match based on caller and called numbers, AND the existing log is still 'initiated'
            return rc.call_status === 'initiated' && rcCaller && rcCalled && rcCaller === agentNumClean && rcCalled === customerNumClean;
          });
          if (found) {
            matchedExistingCall = { ...found } as unknown as typeof existingCall;
          }
        }
      }

      // Parse duration safely
      const callDuration = typeof durationVal === 'number' ? durationVal :
        (typeof durationVal === 'string' ? parseInt(durationVal, 10) : 0) || 0;

      // Parse timestamps safely
      const parseTimestamp = (timestamp: string | null | undefined): string | null => {
        return this.normalizeTimestamp(timestamp);
      };

      // Try to find agent by phone number if agent_id is not provided
      let agentId = payload.agent_id || null;
      let isResolvedAgentAvailable = false;

      // Optimization: use existing call log's agent_id if available to avoid DB lookup
      if (!agentId && existingCall?.agent_id) {
        agentId = existingCall.agent_id;
        // Fetch availability for existing agent
        const { data: existingAgent } = await supabase
          .from('users')
          .select('is_available_for_calls')
          .eq('id', agentId)
          .single();
        isResolvedAgentAvailable = !!existingAgent?.is_available_for_calls;
      }

      if (!agentId && agentPhoneToMatch) {

        // Fetch users in org
        const agentDataQuery = await supabase
          .from('users')
          .select('id, name, phone, callerdesk_extension, tata_extension, is_available_for_calls')
          .eq('organization_id', organizationId);

        const agents = agentDataQuery.data;
        const usersError = agentDataQuery.error;

        const agentsList = (agents || []) as unknown as CrmUserProfile[];

        if (usersError) {
          console.error('❌ [CallerDeskService] Error fetching users:', usersError);
        }

        if (agentsList.length > 0) {
          // Normalize input
          const cleanInput = agentPhoneToMatch.replace(/\D/g, '');
          const last10 = cleanInput.slice(-10);
          const agentEmail = payload.agent_email;

          let matchedAgent = agentsList.find((a: CrmUserProfile) => {
            // 1. Match by Email (Highest Priority if provided)
            if (agentEmail && a.email && a.email.toLowerCase() === agentEmail.toLowerCase()) return true;

            // 2. Match by CallerDesk Specific Extension (High Priority)
            if (a.callerdesk_extension && a.callerdesk_extension === agentPhoneToMatch) return true;

            // 3. Match by Phone Number (Low Priority)
            if (last10.length >= 10) {
              const p = (a.phone || '').replace(/\D/g, '').slice(-10);
              return p === last10;
            }
            return false;
          });

          // 3. Match by Group ID (Low Priority Fallback)
          if (!matchedAgent && agentPhoneToMatch.length < 10 && cleanInput.length > 0) {
            const groupDetails = await this.getGroupDetails(organizationId, agentPhoneToMatch);
            if (groupDetails && groupDetails.members && groupDetails.members.length > 0) {
              for (const member of groupDetails.members) {
                const mNum = member.member_num.replace(/\D/g, '').slice(-10);
                const found = agentsList.find((a: CrmUserProfile) => (a.phone || '').replace(/\D/g, '').slice(-10) === mNum);
                if (found) {
                  matchedAgent = found;
                  break;
                }
              }
            }
          }

          if (matchedAgent) {
            agentId = matchedAgent.id;
            isResolvedAgentAvailable = !!matchedAgent.is_available_for_calls;
          } else {
          }
        }
      }

      // --- FILTER LOGIC: Agent not found ---
      if (!agentId) {
        console.warn(`⚠️ [CallerDeskService] Agent could not be resolved for webhook. Discarding call log.`);
        return; // Don't store logs with null agent_id
      }

      // Determine lead_id logic
      let leadId: string | null = null;

      // If we have an existing call log, start with its lead_id
      if (existingCall?.lead_id) {
        leadId = existingCall.lead_id;
      }

      // If no lead_id yet, try to find one based on phone numbers
      if (!leadId) {
        // customerPhone is already determined at the top based on Call Type/Direction rules

        if (customerPhone) {
          const cleanCustomerPhone = customerPhone.replace(/\D/g, '').slice(-10);
          if (cleanCustomerPhone.length >= 10) {
            // Search for existing lead
            // Note: We use ilike for loose matching on end of string if possible, or just exact match on strict fields
            // But since phone numbers are messy, let's fetch potentail matches and filter in JS or use a broad text search
            // Using 'ilike' with % is strictly for text columns.

            const { data: leads } = await supabase
              .from('leads')
              .select('id, full_name, phone, mobile')
              .eq('organization_id', organizationId)
              .or(`mobile.eq.${cleanCustomerPhone},phone.eq.${cleanCustomerPhone},phone.ilike.%${cleanCustomerPhone},mobile.ilike.%${cleanCustomerPhone}`)
              .limit(1);

            if (leads && leads.length > 0) {
              leadId = leads[0]!.id; // Fix 'object possibly undefined' lint
            } else if (callType === 'inbound') {
              // Direct creation if not found (Skip complex duplicate check to ensure creation)
              // We already checked for existing lead above using flexible matching

              const shouldCreate = true;

              if (shouldCreate) {
                // Create new lead

                // callStatus is like 'answered', 'missed', etc. Capitalize for sub_source

                const subSource = callStatus ? (callStatus.charAt(0).toUpperCase() + callStatus.slice(1)) : 'CallerDesk';

                // Use a deterministic ID for inbound leads based on phone and org to prevent race-condition duplicates
                const newLeadId = `cd_${organizationId}_${cleanCustomerPhone}`;

                const { data: newLead, error: leadError } = await supabase
                  .from('leads')
                  .upsert({
                    id: newLeadId,
                    organization_id: organizationId,
                    phone: customerPhone,
                    mobile: cleanCustomerPhone,
                    first_name: 'Caller',
                    last_name: 'Desk',
                    full_name: 'Caller Desk',
                    lead_source: 'Inbound Call',
                    subsource: subSource, // Set subsource to formatted call status
                    status: 'Contacted', // They called us, so it's a contact
                    description: `Inbound ${callStatus} call via CallerDesk / ${subSource}`,
                    assigned_to: agentId || null
                  }, { onConflict: 'id' })
                  .select('id, full_name')
                  .single();

                if (newLead) {
                  leadId = newLead.id;
                  console.log(`✅ [CallerDeskService] Created new lead: ${newLead.id}`);

                  // Notify stakeholders about the new lead from CallerDesk
                  try {
                    await notifyNewLeadToOrganization({
                      leadId: newLead.id,
                      leadName: 'Caller Desk Lead',
                      leadSource: 'CallerDesk',
                      organizationId: organizationId,
                      leadPhone: customerPhone,
                      leadCompany: 'CallerDesk Inbound',
                      createdByUserName: 'CallerDesk System'
                    });
                    console.log('   🔔 Notification sent for CallerDesk lead');
                  } catch (notifyError) {
                    console.error('   ❌ Failed to send notification for CallerDesk lead:', notifyError);
                  }

                  // Direct insert timeline event for now
                  await supabase.from('timeline_events').insert({
                    lead_id: newLead.id,
                    event_type: 'call',
                    event_subtype: 'inbound_call',
                    title: 'Lead Created from Inbound Call',
                    description: `New lead created from inbound CallerDesk call (${callStatus}).`,
                    metadata: {
                      created_via: 'callerdesk_inbound_call',
                      call_id: callId,
                      caller_number: customerPhone || cleanCustomerPhone
                    },
                    priority: 'normal',
                    agent_id: agentId || organizationId,
                    organization_id: organizationId,
                    event_date: new Date().toISOString()
                  });
                } else if (leadError) {
                  console.error('❌ [CallerDeskService] Failed to create new lead:', leadError);
                }
              }
            }
          }
        }
      }

      // --- CRITICAL FIX: Ensure Inbound Lead Assignment ---
      if (callType === 'inbound' && leadId && agentId) {
        // Fetch current assignment to avoid unnecessary updates/overwrites
        const { data: currentLead } = await supabase
          .from('leads')
          .select('assigned_to')
          .eq('id', leadId)
          .single();

        const isAnswered = ['answered', 'completed'].includes(callStatus);

        if (!currentLead?.assigned_to || isAnswered) {
          await supabase.from('leads').update({ assigned_to: agentId }).eq('id', leadId);
        } else {
        }
      } else if (callType === 'inbound' && leadId && !agentId) {
        // Rule-based assignment if no agent was matched
        await this.runInboundAssignmentRule(organizationId, leadId);
      }

      // --- REAL-TIME POPUP TRIGGER ---
      // Trigger popup immediately after resolving Lead and Agent, before DB writes to minimize delay
      // This ensures popups trigger for both Inbound (New Log) and Outbound (Existing Log) calls
      const hadConversation = (callStatus === 'answered' || callStatus === 'completed') && (callDuration > 0);

      // Check for strict Agent Answer in hangup_cause (e.g. "ANSWER(16-Agent)")
      const hangupCauseAgentAnswer = payload.hangup_cause?.includes('ANSWER(16-Agent)') || false;

      const legAPicked = Boolean(payload.LegA_Picked_time && String(payload.LegA_Picked_time).length > 5);

      if ((hadConversation || legAPicked || hangupCauseAgentAnswer || callStatus === 'missed' || callStatus === 'answered' || callStatus === 'completed') && leadId && agentId) {
        if (this.io && typeof this.io === 'object' && 'emit' in this.io) {
          (this.io as { emit: (event: string, data: Record<string, unknown>) => void }).emit('call-completed', {
            leadId,
            agentId,
            organizationId,
            callId: callId,
            callStatus,
            callDuration: callDuration,
            recordingUrl: recordingUrl || null,
            hangupCause: payload.hangup_cause,
            timestamp: new Date().toISOString()
          });
        }
      }
      // -------------------------------

      // Determine correct caller/called numbers based on call direction:
      // Inbound: caller = customer (who called in), called = agent/receiver
      // Outbound: caller = agent (who placed the call), called = customer
      const validAgentPhone = (agentPhoneToMatch && agentPhoneToMatch !== '0') ? agentPhoneToMatch : null;
      const resolvedCallerNumber = callType === 'inbound'
        ? (customerPhone || sourceNum || null)
        : (validAgentPhone || sourceNum || null);
      const resolvedCalledNumber = callType === 'inbound'
        ? (validAgentPhone || destNum || null)
        : (customerPhone || destNum || null);

      const callLogData = {
        organization_id: organizationId,
        smartflo_call_id: callId,
        calling_platform: 'callerdesk',
        call_type: callType,
        caller_number: resolvedCallerNumber,
        called_number: resolvedCalledNumber,
        call_status: callStatus,
        call_duration: callDuration,
        call_start_time: parseTimestamp(startTimeVal),
        call_end_time: parseTimestamp(endTimeVal),
        recording_url: recordingUrl || null,
        agent_id: agentId,
        lead_id: leadId,
        notes: payload.event_type ? `Last Event: ${payload.event_type}` : null,
        webhook_metadata: payload
      };

      // --- FINAL VALIDATION: caller/called must be valid 10+ digit numbers and different ---
      const finalCallerClean = clean(resolvedCallerNumber);
      const finalCalledClean = clean(resolvedCalledNumber);

      if (!finalCallerClean || finalCallerClean.length < 10) {
        console.warn(`⚠️ [CallerDeskService] Invalid caller_number: "${resolvedCallerNumber}". Not storing call log.`);
        return;
      }
      if (!finalCalledClean || finalCalledClean.length < 10) {
        console.warn(`⚠️ [CallerDeskService] Invalid called_number: "${resolvedCalledNumber}". Not storing call log.`);
        return;
      }
      if (finalCallerClean === finalCalledClean) {
        console.warn(`⚠️ [CallerDeskService] caller and called are the same number: "${finalCallerClean}". Not storing call log.`);
        return;
      }

      if (matchedExistingCall) {
        // Update existing call log

        // The socket emission logic was moved up to ensure it triggers for both new and existing calls,
        // and to minimize delay for real-time popups.
        // The `hadConversation` and `legAPicked` variables are already defined globally above.

        // This block previously contained the socket emission logic.
        // It is now removed as the logic has been moved to a higher scope.
        // The `if (!this.io)` and `else if (!hadConversation)` checks are also removed
        // as they are part of the moved emission logic.

        if (matchedExistingCall.agent_id && !agentId) {
          delete (callLogData as Record<string, unknown>).agent_id; // Don't nullify existing agent_id
        }

        if (!matchedExistingCall.smartflo_call_id && callId) {
          (callLogData as Record<string, unknown>).smartflo_call_id = callId;
        }

        // Ensure lead_id is updated if it was resolved during webhook processing
        if (!matchedExistingCall.lead_id && leadId) {
          (callLogData as Record<string, unknown>).lead_id = leadId;
        }

        const { error: updateError } = await supabase
          .from('call_logs')
          .update(callLogData)
          .eq('id', matchedExistingCall.id);

        if (updateError) {
          console.error('❌ [CallerDeskService] Error updating call log:', updateError);
          throw updateError;
        }

        // If call ended, clear agent's current_call_id
        if (callStatus === 'completed' || callStatus === 'failed' || callStatus === 'busy' ||
          callStatus === 'no_answer' || callStatus === 'missed') {

          const targetAgentId = agentId || (matchedExistingCall as CallLog | null)?.agent_id;
          if (targetAgentId) {
            await supabase
              .from('users')
              .update({ current_call_id: null })
              .eq('id', targetAgentId);
          }

          // CLEANUP: If this call is completed, remove any "initiated" 0s logs for the same agent/customer 
          // created in the last 10 minutes that might have been left behind.
          if (callStatus === 'completed' && agentPhoneToMatch && customerPhone) {
            try {
              const cleanAgent = clean(agentPhoneToMatch);
              const cleanCustomer = clean(customerPhone);
              const windowStart = new Date(Date.now() - 10 * 60 * 1000).toISOString();

              const { data: staleLogs } = await supabase
                .from('call_logs')
                .select('id, caller_number, called_number')
                .eq('organization_id', organizationId)
                .eq('webhook_metadata->>type', 'live_call')
                .eq('call_status', 'initiated')
                .eq('call_duration', 0)
                .gte('call_start_time', windowStart);

              if (staleLogs && staleLogs.length > 0) {
                const logsToDelete = staleLogs.filter(sl =>
                  clean(sl.caller_number as string) === cleanAgent &&
                  clean(sl.called_number as string) === cleanCustomer
                ).map(sl => sl.id);

                if (logsToDelete.length > 0) {
                  await supabase.from('call_logs').delete().in('id', logsToDelete);
                }
              }
            } catch (cleanupErr) {
              console.error('⚠️ [CallerDeskService] Error in stale log cleanup:', cleanupErr);
            }
          }
        }
      } else {
        // Create new call log with upsert based on smartflo_call_id if possible
        const { error: insertError } = await supabase
          .from('call_logs')
          .upsert(callLogData, { onConflict: 'smartflo_call_id' });

        if (insertError) {
          // If upsert fails (maybe smartflo_call_id isn't unique yet in DB schema), fallback to insert
          console.warn('⚠️ [CallerDeskService] Call log upsert failed, falling back to insert:', insertError.message);
          const { error: fallbackError } = await supabase
            .from('call_logs')
            .insert(callLogData);

          if (fallbackError) {
            console.error('❌ [CallerDeskService] Error creating call log:', fallbackError);
            throw fallbackError;
          }
        }

        // If this is an outbound call and we have an agent, mark them as busy
        if (callType === 'outbound' && agentId && callStatus !== 'completed' && callStatus !== 'failed') {
          await supabase
            .from('users')
            .update({ current_call_id: payload.call_id || (payload as Record<string, unknown>).CallSid })
            .eq('id', agentId);
        }
      }

      // NEW: Trigger real-time status update for the dashboard
      await this.emitRealtimeCallStatus(payload as Record<string, unknown>, organizationId);
    } catch (error) {
      console.error('💥 [CallerDeskService] Error processing CallerDesk webhook:', error);
      // Re-throw to allow controller to handle it
      throw error;
    }
  }

  /**
   * NEW: Emit real-time status updates for all call states.
   * This handles the matching and emission logic without modifying existing functions.
   */
  static async emitRealtimeCallStatus(payload: Record<string, unknown>, organizationId: string, ioOverride?: unknown): Promise<void> {
    try {
      const io = (ioOverride || (this as unknown as { io?: unknown }).io) as { emit: (event: string, ...args: unknown[]) => void } | undefined;
      if (!io || typeof io.emit !== 'function') return;

      interface IncomingPayload {
        id?: string;
        call_id?: string;
        smartflo_call_id?: string;
        SourceNumber?: string | number;
        from_number?: string | number;
        DestinationNumber?: string | number;
        to_number?: string | number;
        DialWhomNumber?: string | number;
        dial_whom_number?: string | number;
        agent_number?: string | number;
        agent_id?: string;
        agent_email?: string;
        lead_id?: string;
        member_name?: string;
        MemberName?: string;
        receiver_name?: string;
        CallDuration?: number | string;
        duration?: number | string;
        CallRecordingUrl?: string;
        recording_url?: string;
        answer_time?: string;
        StartTime?: string;
        start_time?: string;
        EndTime?: string;
        end_time?: string;
        DeskPhone?: string;
        deskphone?: string;
        desk_phone?: string;
        CallGroup?: string;
        call_group?: string;
        Channel?: string;
        channel?: string;
        Direction?: string;
        direction?: string;
        agent_name?: string;
        type?: string;
        Status?: string;
        status?: string;
      }

      const p = payload as IncomingPayload;
      const callId = String(p.call_id || p.id || p.smartflo_call_id || Date.now());
      const statusRaw = ((p.Status || p.status || '') as string).toLowerCase();

      const sourceNum = p.SourceNumber ? String(p.SourceNumber) : (p.from_number ? String(p.from_number) : '');
      const destNum = p.DestinationNumber ? String(p.DestinationNumber) : (p.to_number ? String(p.to_number) : '');
      const dialWhomNum = p.DialWhomNumber ? String(p.DialWhomNumber) : (p.dial_whom_number ? String(p.dial_whom_number) : (p.agent_number ? String(p.agent_number) : ''));

      const rawDirection: string = (p.Direction || p.direction || '').toUpperCase();

      // Determine call type and party mapping
      let callType: 'inbound' | 'outbound' = 'inbound';
      let customerPhone = sourceNum;
      let agentPhone = destNum;

      const callGroup = String(p.CallGroup || p.call_group || '');
      if (rawDirection === 'IVR' || rawDirection === 'INBOUND' || rawDirection.includes('IN') || callGroup.toLowerCase().includes('incoming')) {
        callType = 'inbound';
        customerPhone = sourceNum;
        agentPhone = dialWhomNum || destNum;
      } else {
        callType = 'outbound';
        agentPhone = dialWhomNum || (p.agent_number as string) || sourceNum;
        customerPhone = destNum || (agentPhone !== sourceNum ? sourceNum : '');
      }

      // Resolve Agent, Lead, and Desk Phone
      let agentId = p.agent_id;
      let agentName = p.member_name || p.MemberName || p.receiver_name || p.agent_name || null;
      let leadId = p.lead_id;
      let leadName = null;

      let deskPhone = (p.DeskPhone || p.deskphone || p.desk_phone) as string;
      if (!deskPhone) {
        deskPhone = callType === 'inbound' ? destNum : (p.DialWhomNumber as string || p.to_number as string);
      }

      // 1. Agent Resolution (Priority: Email)
      if (!agentId && (agentPhone || p.agent_email)) {
        const cleanPhone = agentPhone ? (agentPhone as string).replace(/\D/g, '').slice(-10) : null;
        const agentEmail = p.agent_email || null;

        let query = supabase.from('users').select('id, name').eq('organization_id', organizationId);
        if (agentEmail) {
          query = query.ilike('email', agentEmail.toLowerCase());
        } else if (cleanPhone) {
          query = query.filter('phone', 'ilike', `%${cleanPhone}%`);
        }

        const { data: agent } = await query.maybeSingle();
        if (agent) {
          agentId = agent.id;
          if (!agentName) agentName = agent.name;
        }
      } else if (agentId && !agentName) {
        const { data: agent } = await supabase.from('users').select('name').eq('id', agentId).maybeSingle();
        if (agent) agentName = agent.name;
      }

      // 2. Lead Resolution
      if (!leadId && customerPhone) {
        const cleanCustomer = (customerPhone as string).replace(/\D/g, '').slice(-10);
        const { data: lead } = await supabase
          .from('leads')
          .select('id, full_name')
          .eq('organization_id', organizationId)
          .filter('phone', 'ilike', `%${cleanCustomer}%`)
          .maybeSingle();
        if (lead) {
          leadId = lead.id;
          leadName = lead.full_name;
        }
      }

      // Final status mapping
      let callStatus = statusRaw;
      if (statusRaw.includes('cancel')) callStatus = 'missed';
      else if (['answered', 'picked', 'connected'].includes(statusRaw) || p.answer_time) callStatus = 'answered';
      else if (statusRaw.includes('transfer') || statusRaw.includes('ringing') || statusRaw.includes('dialing')) callStatus = 'ringing';
      else if (['completed', 'ended'].includes(statusRaw) || p.EndTime || p.end_time) callStatus = 'completed';

      const isTerminal = ['completed', 'failed', 'busy', 'no_answer', 'missed', 'ended', 'hungup', 'hangup', 'canceled', 'cancelled', 'rejected'].includes(callStatus);
      const eventName = isTerminal ? 'call-completed' : 'call-status-update';

      const broadcastPayload = {
        leadId,
        leadName,
        agentId,
        agentName,
        organizationId,
        callId,
        callStatus,
        callDuration: parseInt((p.CallDuration || p.duration || '0') as string, 10),
        recordingUrl: p.CallRecordingUrl || p.recording_url || null,
        timestamp: p.StartTime || p.start_time || new Date().toISOString(),
        // Extra fields for Live Call dashboard
        callerNumber: (callType === 'outbound' ? agentPhone : customerPhone) || '—',
        receiverNumber: (callType === 'outbound' ? customerPhone : agentPhone) || '—',
        deskPhone: deskPhone || '—',
        callGroup: p.CallGroup || p.call_group || (rawDirection === 'IVR' ? 'IVR' : 'Outbound'),
        channel: p.Channel || p.channel || rawDirection,
        direction: callType,
        type: p.type || 'live_call',
        rawPayload: p
      };

      io.emit(eventName, broadcastPayload);

    } catch (err) {
      console.error('❌ [CallerDeskService] Error emitting realtime status:', err);
    }
  }

  /**
   * Run assignment rule for unassigned inbound leads
   */
  static async runInboundAssignmentRule(organizationId: string, leadId: string): Promise<string | null> {
    try {

      // Rule: Assign to the most recently active available agent
      const availableAgents = await this.getAvailableAgents(organizationId);
      if (availableAgents && availableAgents.length > 0) {
        const agentId = availableAgents[0]!.agent_id;

        // Double check lead is still unassigned to prevent race conditions
        const { data: leadStore } = await supabase.from('leads').select('assigned_to').eq('id', leadId).single();
        if (leadStore?.assigned_to) {
          return leadStore.assigned_to;
        }

        const { error: updateError } = await supabase.from('leads').update({ assigned_to: agentId }).eq('id', leadId);

        if (updateError) {
          console.error(`❌ [CallerDeskService] Error applying assignment rule:`, updateError);
          return null;
        }

        return agentId;
      }

      return null;
    } catch (error) {
      console.error('💥 [CallerDeskService] Error in runInboundAssignmentRule:', error);
      return null;
    }
  }

  /**
   * Normalize CallerDesk timestamp to ISO string with IST offset
   */
  public static normalizeTimestamp(timestamp: string | null | undefined): string | null {
    if (!timestamp) return null;

    const trimmed = String(timestamp).trim();
    if (!trimmed) return null;

    // Standardize format: Space -> T
    const base = trimmed.replace(/[ n]/, 'T');

    // Check for explicit timezone
    const hasZ = /[zZ]$/.test(trimmed);
    const hasOffset = /[+-]\d{2}(:?\d{2})?$/.test(trimmed);
    const hasTimezone = hasZ || hasOffset;
    const isZeroOffset = hasZ || /[+-]00(:?00)?$/.test(trimmed);

    // If it has a non-zero offset, trust it completely
    if (hasTimezone && !isZeroOffset) {
      try {
        const d = new Date(base);
        return isNaN(d.getTime()) ? null : d.toISOString();
      } catch { return null; }
    }

    // Heuristic: If we treat the numbers as UTC, does it make sense?
    // CallerDesk often sends local time without offset.
    // However, if the "UTC" version is in the future, it's definitely mislabeled local.
    try {
      // Clean base (remove trailing Z/00 if any for fresh calculation)
      const cleanBase = base.replace(/[zZ]$/, '').replace(/([+-]00(:?00)?)$/, '');

      const asUtc = new Date(cleanBase + 'Z');
      const now = new Date();

      // If treated as UTC it's more than 1 minute in the future, 
      // it is ALMOST CERTAINLY local IST mislabeled as UTC.
      const diffMinutes = (asUtc.getTime() - now.getTime()) / 60000;

      if (diffMinutes > 1) {
        // Force IST
        const d = new Date(`${cleanBase}${CALLERDESK_IST_OFFSET}`);
        return isNaN(d.getTime()) ? null : d.toISOString();
      }

      // If it's in the past as UTC, we have a dilemma. 
      // But usually, if it has Z or +00, and it's in the past, we should TRUST it as UTC.
      // If it has NO timezone and it's in the past, it's still usually IST.
      if (!hasTimezone) {
        const d = new Date(`${cleanBase}${CALLERDESK_IST_OFFSET}`);
        return isNaN(d.getTime()) ? null : d.toISOString();
      }

      // It had a zero offset and it's in the past. Trust it as UTC.
      return asUtc.toISOString();
    } catch {
      return null;
    }
  }
}


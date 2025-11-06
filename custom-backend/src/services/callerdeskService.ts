// CallerDesk Service
// This service handles API calls and webhook processing for CallerDesk integration

import { supabase } from '../config/database.js';
import { 
  CallerDeskConfig, 
  CallerDeskCall, 
  CallerDeskWebhookPayload, 
  CallInitiationRequest, 
  CallInitiationResponse,
  CallLog,
  AgentAvailability,
  CallRoutingRequest,
  CallRoutingResponse
} from '../types/callerdesk.js';

export class CallerDeskService {
  
  /**
   * Get CallerDesk API base URL
   */
  static getBaseUrl(): string {
    return 'https://app.callerdesk.io/api';
  }

  /**
   * Get CallerDesk configuration for an organization
   */
  static async getOrganizationConfig(organizationId: string): Promise<CallerDeskConfig | null> {
    try {
      const { data, error } = await supabase
        .from('organization_tata_tele_config')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .eq('calling_platform', 'callerdesk')
        .maybeSingle();

      if (error) {
        // Handle table not found or no rows gracefully
        if (error.code === 'PGRST205' || error.code === 'PGRST116') {
          return null;
        }
        console.error('Error fetching CallerDesk config:', error);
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
    } catch (error) {
      console.error('Error in getOrganizationConfig:', error);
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
      console.log('🔍 [CallerDeskService] Testing CallerDesk connection...');
      console.log('📋 [CallerDeskService] Test parameters:', {
        organizationToken: params.organizationToken,
        apiKey: params.apiKey?.substring(0, 20) + '...',
        apiSecret: params.apiSecret ? '***' : 'missing',
        integrationKey: params.integrationKey?.substring(0, 20) + '...',
        accountId: params.accountId
      });

      // Test the API credentials using update-working-status-v2 endpoint
      const callerDeskUrl = `${this.getBaseUrl()}/update-working-status-v2?authcode=${encodeURIComponent(params.apiKey)}&member_name=testuser&member_num=9999999999&direction=IVR&working_status=${encodeURIComponent('Login')}`;
      
      console.log('📡 [CallerDeskService] CallerDesk API Request:', callerDeskUrl.replace(params.apiKey, '***'));

      const response = await fetch(callerDeskUrl, { 
        method: 'GET' 
      });

      const responseText = await response.text();
      let responseData;

      try {
        responseData = JSON.parse(responseText);
      } catch (e) {
        console.error('❌ [CallerDeskService] Failed to parse response:', responseText);
        return {
          success: false,
          message: 'Invalid response from CallerDesk API'
        };
      }

      console.log('📨 [CallerDeskService] CallerDesk API Response:', responseData);

      // Validate response
      if (response.ok && responseData.type === 'success') {
        console.log('✅ [CallerDeskService] CallerDesk connection test successful');
        return {
          success: true,
          message: 'CallerDesk API credentials are valid'
        };
      } else {
        const errorMessage = responseData.message || response.statusText || 'Invalid credentials';
        console.log('❌ [CallerDeskService] CallerDesk connection test failed:', {
          status: response.status,
          statusText: response.statusText,
          error: errorMessage,
          response: responseData
        });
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
      console.log(`🔍 [CallerDeskService] Fetching agents for organization_id: ${organizationId}`);
      
      // First, get agents with current_call_id set and clear stale ones
      const { data: busyAgents, error: busyError } = await supabase
        .from('users')
        .select('id, current_call_id')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .not('current_call_id', 'is', null);

      if (!busyError && busyAgents && busyAgents.length > 0) {
        console.log(`🔍 [CallerDeskService] Found ${busyAgents.length} agents with current_call_id set, checking if calls are still active...`);
        
        // Check if these calls are actually completed/ended
        for (const agent of busyAgents) {
          const { data: callLog, error: logError } = await supabase
            .from('call_logs')
            .select('call_status, call_end_time, created_at')
            .eq('smartflo_call_id', agent.current_call_id)
            .eq('calling_platform', 'callerdesk')
            .single();

          const hasEnded = callLog && callLog.call_status && 
            ['completed', 'failed', 'busy', 'no_answer', 'missed'].includes(callLog.call_status);
          
          const hasEndTime = callLog && callLog.call_end_time;
          
          const isOld = callLog && callLog.created_at && 
            (Date.now() - new Date(callLog.created_at).getTime() > 5 * 60 * 1000);
          
          const shouldClear = !callLog || hasEnded || hasEndTime || isOld;

          if (shouldClear) {
            console.log(`🧹 [CallerDeskService] Auto-clearing stale current_call_id for agent ${agent.id}`);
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

      console.log(`📊 [CallerDeskService] Found ${data?.length || 0} available agents`);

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
      console.log('🚀 [CallerDeskService] initiateOutboundCall called');

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', request.organizationToken)
        .eq('role', 'organization')
        .single();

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
        console.error('❌ [CallerDeskService] CallerDesk configuration not found');
        return {
          success: false,
          callId: '',
          message: 'CallerDesk configuration not found',
          error: 'CONFIG_NOT_FOUND'
        };
      }

      // Get agent details
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('id, name, phone, is_available_for_calls, current_call_id')
        .eq('id', request.agentId)
        .single();

      if (agentError || !agentData) {
        console.error('❌ [CallerDeskService] Agent not found');
        return {
          success: false,
          callId: '',
          message: 'Agent not found',
          error: 'AGENT_NOT_FOUND'
        };
      }

      // Check if agent has a current call that might be stale
      if (agentData.current_call_id) {
        // Check if the call is actually still active
        const { data: callLog } = await supabase
          .from('call_logs')
          .select('call_status, call_end_time, created_at')
          .eq('smartflo_call_id', agentData.current_call_id)
          .eq('calling_platform', 'callerdesk')
          .single();

        const isStale = !callLog || 
          (callLog.call_status && ['completed', 'failed', 'busy', 'no_answer', 'missed'].includes(callLog.call_status)) ||
          callLog.call_end_time ||
          (callLog.created_at && (Date.now() - new Date(callLog.created_at).getTime() > 5 * 60 * 1000));

        if (isStale) {
          // Clear stale current_call_id
          console.log(`🧹 [CallerDeskService] Clearing stale current_call_id for agent ${agentData.id}`);
          await supabase
            .from('users')
            .update({ current_call_id: null })
            .eq('id', agentData.id);
          agentData.current_call_id = null;
        } else {
          return {
            success: false,
            callId: '',
            message: `Agent is currently on another call. Please wait for the call to end or assign a different agent.`,
            error: 'AGENT_BUSY'
          };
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
          console.log(`✅ [CallerDeskService] Agent ${request.agentId} is assigned to lead ${request.leadId}, allowing call and auto-enabling availability`);
          shouldAutoEnableAvailability = true;
        }
      }

      // If agent is not available and not assigned to the lead, return error
      if (!agentData.is_available_for_calls && !shouldAutoEnableAvailability) {
        return {
          success: false,
          callId: '',
          message: 'Agent is not marked as available for calls. Please update the agent\'s availability status or assign a different agent.',
          error: 'AGENT_NOT_AVAILABLE'
        };
      }

      // Auto-enable availability if agent is assigned to the lead
      if (shouldAutoEnableAvailability) {
        console.log(`🔄 [CallerDeskService] Auto-enabling availability for agent ${request.agentId}`);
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
      const memberNum = agentData.phone || '9999999999';
      const workingStatus = 'Login';

      // Step 1: Set agent login status
      const statusUrl = `${this.getBaseUrl()}/update-working-status-v2?authcode=${encodeURIComponent(config.api_key)}&member_name=${encodeURIComponent(memberName)}&member_num=${encodeURIComponent(memberNum)}&direction=IVR&working_status=${encodeURIComponent(workingStatus)}`;

      console.log('📡 [CallerDeskService] Step 1 - Setting agent login status:', statusUrl.replace(config.api_key, '***'));

      const statusResponse = await fetch(statusUrl, { 
        method: 'GET' 
      });

      const statusResponseText = await statusResponse.text();
      let statusResponseData;
      
      try {
        statusResponseData = JSON.parse(statusResponseText);
      } catch (e) {
        console.error('❌ [CallerDeskService] Failed to parse status response:', statusResponseText);
        return {
          success: false,
          callId: '',
          message: 'Invalid response from CallerDesk API (status update)',
          error: 'INVALID_RESPONSE'
        };
      }

      console.log('📨 [CallerDeskService] Status update response:', statusResponseData);

      if (statusResponseData.type !== 'success') {
        const errorMessage = statusResponseData.message || 'Failed to update agent status';
        console.error('❌ [CallerDeskService] Status update error:', errorMessage);
        return {
          success: false,
          callId: '',
          message: errorMessage,
          error: 'CALLERDESK_API_ERROR'
        };
      }

      // Step 2: Actually initiate the call by dialing the destination number
      // CallerDesk uses make-call or dial endpoint for outbound calls
      // Format phone number (remove any non-digit characters except +)
      const destinationNumber = request.phoneNumber.replace(/[^\d+]/g, '');
      
      // Try multiple possible CallerDesk API endpoints for making calls
      const makeCallUrls = [
        // Option 1: make-call endpoint
        `${this.getBaseUrl()}/make-call?authcode=${encodeURIComponent(config.api_key)}&member_name=${encodeURIComponent(memberName)}&member_num=${encodeURIComponent(memberNum)}&destination_number=${encodeURIComponent(destinationNumber)}&direction=outbound`,
        // Option 2: dial endpoint
        `${this.getBaseUrl()}/dial?authcode=${encodeURIComponent(config.api_key)}&member_name=${encodeURIComponent(memberName)}&member_num=${encodeURIComponent(memberNum)}&to_number=${encodeURIComponent(destinationNumber)}&direction=outbound`,
        // Option 3: click-to-call endpoint
        `${this.getBaseUrl()}/click-to-call?authcode=${encodeURIComponent(config.api_key)}&member_name=${encodeURIComponent(memberName)}&member_num=${encodeURIComponent(memberNum)}&destination=${encodeURIComponent(destinationNumber)}`
      ];

      let apiCallId = callId;
      let callResponseData = null;
      let callSuccess = false;

      // Try each endpoint until one works
      for (let i = 0; i < makeCallUrls.length; i++) {
        const callUrl = makeCallUrls[i];
        console.log(`📡 [CallerDeskService] Step 2 - Attempting to make call (method ${i + 1}):`, callUrl.replace(config.api_key, '***'));

        try {
          const callResponse = await fetch(callUrl, { 
            method: 'GET' 
          });

          const callResponseText = await callResponse.text();
          
          try {
            callResponseData = JSON.parse(callResponseText);
            console.log(`📨 [CallerDeskService] Call API response (method ${i + 1}):`, callResponseData);

            if (callResponse.ok && callResponseData.type === 'success') {
              // Extract call ID from response
              apiCallId = callResponseData.call_id || callResponseData.id || callResponseData.callId || callId;
              callSuccess = true;
              console.log(`✅ [CallerDeskService] Call initiated successfully using method ${i + 1}, call ID: ${apiCallId}`);
              break;
            } else if (callResponseData.type === 'error' || callResponseData.error) {
              console.warn(`⚠️ [CallerDeskService] Method ${i + 1} failed:`, callResponseData.message || callResponseData.error);
              // Continue to next method
              continue;
            }
          } catch (e) {
            console.warn(`⚠️ [CallerDeskService] Method ${i + 1} returned non-JSON response:`, callResponseText);
            // Continue to next method
            continue;
          }
        } catch (error) {
          console.warn(`⚠️ [CallerDeskService] Method ${i + 1} request failed:`, error);
          // Continue to next method
          continue;
        }
      }

      // If all methods failed, return error
      if (!callSuccess) {
        console.error('❌ [CallerDeskService] All call initiation methods failed');
        return {
          success: false,
          callId: '',
          message: 'Failed to initiate call. Please check CallerDesk API documentation for the correct endpoint.',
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
            console.log('⚠️ [CallerDeskService] RPC function not available, using direct update');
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

      console.log('✅ [CallerDeskService] Call initiated successfully:', apiCallId);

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
      console.log('📞 [CallerDeskService] Processing CallerDesk webhook for organization:', organizationId);
      console.log('📨 [CallerDeskService] Webhook payload:', JSON.stringify(payload, null, 2));

      // Validate required fields
      if (!payload.call_id) {
        console.error('❌ [CallerDeskService] Missing call_id in webhook payload');
        throw new Error('Missing call_id in webhook payload');
      }

      if (!payload.direction || !['inbound', 'outbound'].includes(payload.direction)) {
        console.error('❌ [CallerDeskService] Invalid or missing direction in webhook payload:', payload.direction);
        throw new Error('Invalid or missing direction in webhook payload');
      }

      // Determine call type
      const callType = payload.direction === 'inbound' ? 'inbound' : 'outbound';
      
      // Determine call status with better mapping
      let callStatus: CallLog['call_status'] = 'initiated';
      const statusLower = (payload.status || '').toLowerCase();
      
      if (statusLower === 'answered' || payload.answer_time) {
        callStatus = 'answered';
      } else if (statusLower === 'completed' || statusLower === 'ended' || payload.end_time) {
        callStatus = 'completed';
      } else if (statusLower === 'no_answer' || statusLower === 'no-answer') {
        callStatus = 'no_answer';
      } else if (statusLower === 'busy') {
        callStatus = 'busy';
      } else if (statusLower === 'failed' || statusLower === 'failure') {
        callStatus = 'failed';
      } else if (statusLower === 'missed') {
        callStatus = 'missed';
      } else if (statusLower === 'ringing' || statusLower === 'ring') {
        callStatus = 'ringing';
      } else if (statusLower === 'initiated' || statusLower === 'initiate') {
        callStatus = 'initiated';
      }

      console.log(`📊 [CallerDeskService] Parsed webhook: type=${callType}, status=${callStatus}, call_id=${payload.call_id}`);

      // Find existing call log or create new one
      const { data: existingCall, error: findError } = await supabase
        .from('call_logs')
        .select('*')
        .eq('smartflo_call_id', payload.call_id)
        .eq('calling_platform', 'callerdesk')
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (findError && findError.code !== 'PGRST116') {
        console.error('❌ [CallerDeskService] Error finding existing call log:', findError);
        throw findError;
      }

      // Parse duration safely
      const callDuration = typeof payload.duration === 'number' ? payload.duration : 
                          (typeof payload.duration === 'string' ? parseInt(payload.duration, 10) : 0) || 0;

      // Parse timestamps safely
      const parseTimestamp = (timestamp: string | null | undefined): string | null => {
        if (!timestamp) return null;
        try {
          const date = new Date(timestamp);
          if (isNaN(date.getTime())) {
            console.warn('⚠️ [CallerDeskService] Invalid timestamp format:', timestamp);
            return null;
          }
          return date.toISOString();
        } catch (e) {
          console.warn('⚠️ [CallerDeskService] Error parsing timestamp:', timestamp, e);
          return null;
        }
      };

      // Try to find agent by phone number if agent_id is not provided
      let agentId = payload.agent_id || null;
      if (!agentId && payload.agent_number) {
        const { data: agentData } = await supabase
          .from('users')
          .select('id')
          .eq('phone', payload.agent_number)
          .eq('organization_id', organizationId)
          .eq('role', 'agent')
          .maybeSingle();
        
        if (agentData) {
          agentId = agentData.id;
          console.log(`👤 [CallerDeskService] Found agent by phone number: ${agentId}`);
        }
      }

      const callLogData = {
        organization_id: organizationId,
        smartflo_call_id: payload.call_id,
        calling_platform: 'callerdesk',
        call_type: callType,
        caller_number: payload.from_number || null,
        called_number: payload.to_number || null,
        call_status: callStatus,
        call_duration: callDuration,
        call_start_time: parseTimestamp(payload.start_time),
        call_end_time: parseTimestamp(payload.end_time),
        recording_url: payload.recording_url || null,
        agent_id: agentId,
        notes: payload.event_type ? `Event: ${payload.event_type}` : null
      };

      if (existingCall) {
        // Update existing call log
        console.log(`🔄 [CallerDeskService] Updating existing call log: ${existingCall.id}`);
        const { error: updateError } = await supabase
          .from('call_logs')
          .update(callLogData)
          .eq('id', existingCall.id);

        if (updateError) {
          console.error('❌ [CallerDeskService] Error updating call log:', updateError);
          throw updateError;
        }

        console.log('✅ [CallerDeskService] Call log updated successfully');

        // If call ended, clear agent's current_call_id
        if (callStatus === 'completed' || callStatus === 'failed' || callStatus === 'busy' || 
            callStatus === 'no_answer' || callStatus === 'missed') {
          if (existingCall.agent_id) {
            await supabase
              .from('users')
              .update({ current_call_id: null })
              .eq('id', existingCall.agent_id);
            console.log(`🧹 [CallerDeskService] Cleared current_call_id for agent: ${existingCall.agent_id}`);
          }
        }
      } else {
        // Create new call log
        console.log('📝 [CallerDeskService] Creating new call log');
        const { data: newCallLog, error: insertError } = await supabase
          .from('call_logs')
          .insert(callLogData)
          .select()
          .single();

        if (insertError) {
          console.error('❌ [CallerDeskService] Error creating call log:', insertError);
          throw insertError;
        }

        console.log('✅ [CallerDeskService] Call log created successfully:', newCallLog?.id);

        // If this is an outbound call and we have an agent, mark them as busy
        if (callType === 'outbound' && agentId && callStatus !== 'completed' && callStatus !== 'failed') {
          await supabase
            .from('users')
            .update({ current_call_id: payload.call_id })
            .eq('id', agentId);
          console.log(`🔒 [CallerDeskService] Marked agent ${agentId} as busy with call ${payload.call_id}`);
        }
      }

      console.log('✅ [CallerDeskService] Successfully processed CallerDesk webhook');
    } catch (error) {
      console.error('💥 [CallerDeskService] Error processing CallerDesk webhook:', error);
      // Re-throw to allow controller to handle it
      throw error;
    }
  }
}


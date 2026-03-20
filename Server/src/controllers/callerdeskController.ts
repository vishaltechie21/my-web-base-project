// CallerDesk Controller
// This controller handles HTTP requests for CallerDesk integration

import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { CallerDeskService } from '../services/callerdeskService.js';
import {
  CallerDeskWebhookPayload,
  CallInitiationRequest,
  CallRoutingResponse
} from '../types/callerdesk.js';

export class CallerDeskController {

  /**
   * Handle webhook from CallerDesk (without organization token in URL)
   * This handler finds the organization by matching phone numbers or account info
   */
  static async handleWebhook(req: Request, res: Response): Promise<void> {
    try {
      console.log('📞 [CallerDeskController] Received CallerDesk webhook (without token)');

      // Process the webhook payload
      const payload: CallerDeskWebhookPayload = req.body;

      console.log('📥 [CallerDeskController] Received webhook payload:', JSON.stringify(payload, null, 2));

      await CallerDeskController.processWebhookInternal(payload, res);

    } catch (error) {
      console.error('💥 CallerDesk webhook error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Handle GET webhook from CallerDesk (Legacy/Custom format)
   * URL: https://yourdomain.com?SourceNumber=...
   */
  static async handleGetWebhook(req: Request, res: Response): Promise<void> {
    try {
      console.log('📞 [CallerDeskController] Received CallerDesk GET webhook');
      const query = req.query;
      console.log('📥 [CallerDeskController] Received GET query params:', JSON.stringify(query, null, 2));

      // Map GET params to CallerDeskWebhookPayload
      // Param names based on user request: SourceNumber, DestinationNumber, CallDuration, Status, StartTime, EndTime, CallSid, CallRecordingUrl, Direction

      const callSid = query.CallSid as string;
      if (!callSid) {
        console.error("❌ [CallerDeskController] Missing CallSid in GET webhook");
        res.status(400).send('Missing CallSid');
        return;
      }

      const cleanTime = (t: string | undefined) => t ? t.replace('n', 'T') : '';

      let direction: 'inbound' | 'outbound' = 'outbound';
      const rawDirection = (query.Direction as string || '').toUpperCase();
      if (rawDirection.includes('INBOUND')) direction = 'inbound';
      else if (rawDirection.includes('OBD') || rawDirection.includes('OUTBOUND')) direction = 'outbound';

      const payload: CallerDeskWebhookPayload = {
        call_id: callSid,
        from_number: (query.SourceNumber as string) || '',
        to_number: (query.DestinationNumber as string) || '',
        start_time: cleanTime(query.StartTime as string) || new Date().toISOString(),
        answer_time: null, // Not provided in GET params?
        end_time: cleanTime(query.EndTime as string) || null,
        duration: parseInt((query.CallDuration as string) || '0', 10),
        status: (query.Status as string) || 'unknown',
        direction: direction,
        agent_id: null, // Will be resolved by Service based on phone match if possible
        agent_name: null,
        agent_number: null,
        recording_url: (query.CallRecordingUrl as string) || null,
        event_type: 'call_log',
        dial_whom_number: (query.DialWhomNumber as string) || undefined
      };

      await CallerDeskController.processWebhookInternal(payload, res);

    } catch (error) {
      console.error('💥 CallerDesk GET webhook error:', error);
      res.status(500).send('Internal server error');
    }
  }

  /**
   * Internal helper to process webhook payload after extraction
   */
  private static async processWebhookInternal(payload: CallerDeskWebhookPayload, res: Response) {
    // Validate required fields
    if (!payload || typeof payload !== 'object') {
      console.error("❌ [CallerDeskController] Invalid webhook payload: not an object");
      res.status(400).json({ error: 'Invalid webhook payload: expected JSON object' });
      return;
    }

    if (!payload.call_id) {
      console.error("❌ [CallerDeskController] Missing call_id in webhook payload");
      res.status(400).json({ error: 'Invalid webhook payload: missing call_id' });
      return;
    }

    // Try to find organization by matching phone number or account info
    // First, get all active CallerDesk configs
    const { data: configs, error: configError } = await supabase
      .from('organization_tata_tele_config')
      .select('organization_id, smartflo_phone_number, smartflo_account_id')
      .eq('is_active', true)
      .eq('calling_platform', 'callerdesk');

    if (configError || !configs || configs.length === 0) {
      console.error("❌ No active CallerDesk configurations found");
      res.status(404).json({ error: 'No active CallerDesk configuration found' });
      return;
    }

    // Try to match by phone number (to_number for inbound, from_number for outbound)
    let matchedConfig = null;
    const phoneToMatch = payload.direction === 'inbound' ? payload.to_number : payload.from_number;

    // First check dial_whom_number for outbound calls (often matches the DID/Organization number)
    if (payload.direction === 'outbound' && payload.dial_whom_number) {
      matchedConfig = configs.find(config =>
        config.smartflo_phone_number && (
          config.smartflo_phone_number === payload.dial_whom_number ||
          payload.dial_whom_number!.includes(config.smartflo_phone_number) ||
          config.smartflo_phone_number.includes(payload.dial_whom_number!)
        )
      );
      if (matchedConfig) {
        console.log('✅ Matched organization via DialWhomNumber:', payload.dial_whom_number);
      }
    }

    // Fallback to standard phone match if not found
    if (!matchedConfig && phoneToMatch) {
      matchedConfig = configs.find(config =>
        config.smartflo_phone_number && (
          config.smartflo_phone_number === phoneToMatch ||
          phoneToMatch.includes(config.smartflo_phone_number) ||
          config.smartflo_phone_number.includes(phoneToMatch)
        )
      );
    }

    // If no match by phone, use the first active config (for single-org setups)
    if (!matchedConfig && configs.length === 1) {
      matchedConfig = configs[0];
      console.log('⚠️ No phone match found, using single active config');
    }

    if (!matchedConfig) {
      console.error("❌ Could not determine organization from webhook payload");
      console.log('Available configs:', configs.map(c => ({ org_id: c.organization_id, phone: c.smartflo_phone_number })));
      console.log('Payload phone:', phoneToMatch);
      res.status(404).json({ error: 'Could not determine organization' });
      return;
    }

    // Get organization details
    const { data: organization, error: orgError } = await supabase
      .from('users')
      .select('id, name, role')
      .eq('id', matchedConfig.organization_id)
      .eq('role', 'organization')
      .single();

    if (orgError || !organization) {
      console.error("❌ Organization not found for config:", matchedConfig.organization_id);
      res.status(404).json({ error: 'Organization not found' });
      return;
    }

    console.log("🏢 [CallerDeskController] Organization found:", organization.name, "(matched logic)");

    // NEW: Fire real-time status updates (ringing, answered, etc.)
    await CallerDeskService.emitRealtimeCallStatus(payload as unknown as Record<string, unknown>, organization.id);

    // Process the webhook
    await CallerDeskService.processWebhook(payload, organization.id);

    console.log('✅ [CallerDeskController] Successfully processed CallerDesk webhook');
    res.status(200).json({ success: true, message: 'Webhook processed successfully' });
  }

  /**
   * Handle webhook from CallerDesk (with organization token in URL)
   */
  static async handleWebhookByToken(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      console.log('📞 [CallerDeskController] Received CallerDesk webhook for organization:', organizationToken);

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
        .eq('role', 'organization')
        .maybeSingle();

      if (orgError || !organization) {
        console.error("❌ [CallerDeskController] Organization not found for token:", organizationToken);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      console.log("🏢 [CallerDeskController] Organization found:", organization.name);

      // Process the webhook payload
      const payload: CallerDeskWebhookPayload = req.body;

      console.log('📥 [CallerDeskController] Received webhook payload:', JSON.stringify(payload, null, 2));

      // Validate required fields
      if (!payload || typeof payload !== 'object') {
        console.error("❌ [CallerDeskController] Invalid webhook payload: not an object");
        res.status(400).json({ error: 'Invalid webhook payload: expected JSON object' });
        return;
      }

      if (!payload.call_id) {
        console.error("❌ [CallerDeskController] Missing call_id in webhook payload");
        res.status(400).json({ error: 'Invalid webhook payload: missing call_id' });
        return;
      }

      if (!payload.direction || !['inbound', 'outbound'].includes(payload.direction)) {
        console.error("❌ [CallerDeskController] Invalid or missing direction in webhook payload:", payload.direction);
        res.status(400).json({ error: 'Invalid webhook payload: missing or invalid direction' });
        return;
      }

      // NEW: Fire real-time status updates (ringing, answered, etc.)
      await CallerDeskService.emitRealtimeCallStatus(payload as unknown as Record<string, unknown>, organization.id);

      // Process the webhook
      await CallerDeskService.processWebhook(payload, organization.id);

      console.log('✅ [CallerDeskController] Successfully processed CallerDesk webhook');
      res.status(200).json({ success: true, message: 'Webhook processed successfully' });

    } catch (error) {
      console.error('💥 CallerDesk webhook error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Handle webhook from CallerDesk (with integration key in URL)
   */
  static async handleWebhookByIntegrationKey(req: Request, res: Response): Promise<void> {
    try {
      const { integrationKey } = req.params;
      console.log('📞 Received CallerDesk webhook for integration key:', integrationKey);

      // Find organization by integration key
      const { data: config, error: configError } = await supabase
        .from('organization_tata_tele_config')
        .select('organization_id, integration_key, is_active, calling_platform')
        .eq('integration_key', integrationKey)
        .eq('is_active', true)
        .eq('calling_platform', 'callerdesk')
        .maybeSingle();

      if (configError || !config) {
        console.error("❌ No active CallerDesk configuration found for integration key:", integrationKey);
        res.status(404).json({ error: 'No active CallerDesk configuration found for this integration key' });
        return;
      }

      // Get organization details
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('id', config.organization_id)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error("❌ Organization not found for config:", config.organization_id);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      console.log("🏢 [CallerDeskController] Organization found:", organization.name, "(matched by integration key)");

      // Process the webhook payload
      const payload: CallerDeskWebhookPayload = req.body;

      console.log('📥 [CallerDeskController] Received webhook payload:', JSON.stringify(payload, null, 2));

      // Validate required fields
      if (!payload || typeof payload !== 'object') {
        console.error("❌ [CallerDeskController] Invalid webhook payload: not an object");
        res.status(400).json({ error: 'Invalid webhook payload: expected JSON object' });
        return;
      }

      if (!payload.call_id) {
        console.error("❌ [CallerDeskController] Missing call_id in webhook payload");
        res.status(400).json({ error: 'Invalid webhook payload: missing call_id' });
        return;
      }

      if (!payload.direction || !['inbound', 'outbound'].includes(payload.direction)) {
        console.error("❌ [CallerDeskController] Invalid or missing direction in webhook payload:", payload.direction);
        res.status(400).json({ error: 'Invalid webhook payload: missing or invalid direction' });
        return;
      }

      // Process the webhook
      await CallerDeskService.processWebhook(payload, organization.id);

      console.log('✅ [CallerDeskController] Successfully processed CallerDesk webhook');
      res.status(200).json({ success: true, message: 'Webhook processed successfully' });

    } catch (error) {
      console.error('💥 CallerDesk webhook error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Initiate outbound call
   */
  static async initiateCall(req: Request, res: Response): Promise<void> {
    try {
      const {
        organizationToken,
        leadId,
        phoneNumber,
        agentId,
        agentNumber,
        customerNumber,
        callFromDid,
        campaignId,
        campaignName,
        memberId
      } = req.body;

      console.log('📞 [CallerDeskController] Initiating outbound call');

      // Validate required fields
      if (!organizationToken || !phoneNumber || !agentId) {
        console.error('❌ [CallerDeskController] Missing required fields');
        res.status(400).json({
          error: 'Missing required fields',
          message: 'organizationToken, phoneNumber, and agentId are required'
        });
        return;
      }

      const request: CallInitiationRequest = {
        organizationToken,
        leadId,
        phoneNumber,
        agentId,
        agentNumber,
        customerNumber,
        callFromDid,
        campaignId,
        campaignName,
        memberId
      };

      const result = await CallerDeskService.initiateOutboundCall(request);

      // Always return the result, even if it failed, so the frontend can display the error message
      if (result.success) {
        res.status(200).json(result);
      } else {
        res.status(400).json(result);
      }
    } catch (error) {
      console.error('💥 [CallerDeskController] Error initiating call:', error);
      res.status(500).json({
        success: false,
        callId: '',
        message: 'Internal server error',
        error: 'INTERNAL_ERROR'
      });
    }
  }

  /**
   * Get call logs for an organization
   */
  static async getCallLogs(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      const limit = parseInt(req.query.limit as string) || 50;

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id')
        .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
        .eq('role', 'organization')
        .maybeSingle();

      if (orgError || !organization) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Get call logs for CallerDesk platform
      const { data: callLogs, error: logsError } = await supabase
        .from('call_logs')
        .select('*')
        .eq('organization_id', organization.id)
        .eq('calling_platform', 'callerdesk')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (logsError) {
        console.error('Error fetching call logs:', logsError);
        res.status(500).json({ error: 'Failed to fetch call logs' });
        return;
      }

      res.status(200).json({ data: callLogs || [] });
    } catch (error) {
      console.error('Error in getCallLogs:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Get available agents for an organization
   */
  static async getAvailableAgents(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id')
        .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
        .eq('role', 'organization')
        .maybeSingle();

      if (orgError || !organization) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      const agents = await CallerDeskService.getAvailableAgents(organization.id);
      res.status(200).json({ data: agents });
    } catch (error) {
      console.error('Error in getAvailableAgents:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Update agent availability
   */
  static async updateAgentAvailability(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      const { agentId, isAvailable } = req.body;

      if (!agentId || typeof isAvailable !== 'boolean') {
        res.status(400).json({ error: 'agentId and isAvailable are required' });
        return;
      }

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id')
        .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
        .eq('role', 'organization')
        .maybeSingle();

      if (orgError || !organization) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Update agent availability
      const { error: updateError } = await supabase
        .from('users')
        .update({
          is_available_for_calls: isAvailable,
          last_seen: new Date().toISOString()
        })
        .eq('id', agentId)
        .eq('organization_id', organization.id);

      if (updateError) {
        console.error('Error updating agent availability:', updateError);
        res.status(500).json({ error: 'Failed to update agent availability' });
        return;
      }

      res.status(200).json({ success: true, message: 'Agent availability updated' });
    } catch (error) {
      console.error('Error in updateAgentAvailability:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Handle call routing request (for API Dialplan)
   */
  static async handleCallRouting(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      const { incomingNumber, callerNumber } = req.body;

      console.log('🔄 Handling call routing request:', { organizationToken, incomingNumber, callerNumber });

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
        .eq('role', 'organization')
        .maybeSingle();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Generate call ID for routing
      const callId = `cd_inbound_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Assign call to available agent
      const routingResult = await CallerDeskService.assignCallToAgent(organization.id, callId);

      // Create routing response
      const routingResponse: CallRoutingResponse = {
        success: routingResult.success,
        agentId: routingResult.agentId,
        agentName: routingResult.agentName,
        agentNumber: routingResult.agentNumber,
        message: routingResult.success ? 'Call routed successfully' : 'No available agents, routing to voicemail'
      };

      if (routingResponse.success) {
        console.log('✅ Call routed to agent:', routingResponse.agentName);
      } else {
        console.log('⚠️ No available agents found');
      }

      res.status(200).json(routingResponse);
    } catch (error) {
      console.error('💥 Error in handleCallRouting:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Test connection with CallerDesk API
   */
  static async testConnection(req: Request, res: Response): Promise<void> {
    try {
      console.log('🔍 Received CallerDesk test connection request body:', JSON.stringify(req.body, null, 2));
      const { organizationToken, apiKey, apiSecret, integrationKey, accountId } = req.body;

      if (!organizationToken || !apiKey || !apiSecret || !integrationKey || !accountId) {
        res.status(400).json({
          success: false,
          message: 'Missing required parameters'
        });
        return;
      }

      // Test the CallerDesk API credentials
      const result = await CallerDeskService.testConnection({
        organizationToken,
        apiKey,
        apiSecret,
        integrationKey,
        accountId
      });

      res.status(result.success ? 200 : 400).json(result);

    } catch (error) {
      console.error('💥 CallerDesk test connection error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  /**
   * Update call outcome
   */
  static async updateCallOutcome(req: Request, res: Response): Promise<void> {
    try {
      const { callId } = req.params;
      const { outcome, notes } = req.body;

      const { error } = await supabase
        .from('call_logs')
        .update({
          call_outcome: outcome,
          notes: notes || null
        })
        .eq('id', callId)
        .eq('calling_platform', 'callerdesk');

      if (error) {
        console.error('Error updating call outcome:', error);
        res.status(500).json({ error: 'Failed to update call outcome' });
        return;
      }

      res.status(200).json({ success: true, message: 'Call outcome updated' });
    } catch (error) {
      console.error('Error in updateCallOutcome:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
}


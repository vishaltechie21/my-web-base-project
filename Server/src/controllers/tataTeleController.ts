// Tata Tele Smartflo Controller
// This controller handles HTTP requests for Tata Tele Smartflo integration

import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { TataTeleService } from '../services/tataTeleService.js';
import {
  TataTeleWebhookPayload,
  CallInitiationRequest,
  CallInitiationResponse,
  CallRoutingRequest,
  CallRoutingResponse
} from '../types/tataTele.js';

export class TataTeleController {

  /**
   * Handle webhook from Tata Tele Smartflo
   */
  static async handleWebhookByToken(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;

      // Enhanced logging for debugging
      console.log('\n📞 ========== TATA TELE WEBHOOK RECEIVED ==========');
      console.log('📅 Timestamp:', new Date().toISOString());
      console.log('🔑 Organization Token:', organizationToken);
      console.log('📦 Request Method:', req.method);
      console.log('🌐 Request URL:', req.url);
      console.log('📋 Content-Type:', req.headers['content-type']);
      console.log('📊 Request Body Type:', typeof req.body);
      console.log('📊 Request Body:', JSON.stringify(req.body, null, 2));
      console.log('📊 Request Body Keys:', Object.keys(req.body || {}));

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
        .eq('role', 'organization')
        .maybeSingle();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        console.error("❌ Organization Error:", orgError);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      console.log("🏢 Organization found:", organization.name, `(ID: ${organization.id})`);

      // Process the webhook payload
      const payload: TataTeleWebhookPayload = req.body;

      // Validate required fields - accept uuid, call_id, or ref_id (Click-to-Call uses ref_id)
      const callIdentifier = payload.uuid || payload.call_id || payload.ref_id;
      if (!callIdentifier) {
        console.error("❌ Invalid webhook payload - Missing call identifier (uuid, call_id, or ref_id)");
        console.error("   - Full payload:", JSON.stringify(payload, null, 2));
        res.status(400).json({ error: 'Invalid webhook payload', details: { uuid: false, call_id: false, ref_id: false } });
        return;
      }

      // Normalize: ensure uuid field is populated for downstream processing
      if (!payload.uuid && callIdentifier) {
        (payload as unknown as Record<string, unknown>).uuid = callIdentifier;
        console.log('🔄 Normalized call identifier to uuid:', callIdentifier);
      }

      // Auto-detect direction if missing (for inbound calls)
      if (!payload.direction) {
        console.log('⚠️ Direction field missing, attempting auto-detection...');

        // Check if it's an inbound call by looking for clues:
        // 1. If there's no "Dialer" or "outbound" in any field
        // 2. If there's agent information but no campaign info
        // 3. If call_to_number matches organization's number (we'll handle this in service)

        // For now, default to 'inbound' if direction is missing and it's not obviously outbound
        const hasDialerIndication = JSON.stringify(payload).toLowerCase().includes('dialer') ||
          JSON.stringify(payload).toLowerCase().includes('outbound');

        if (!hasDialerIndication) {
          (payload as unknown as Record<string, unknown>).direction = 'inbound';
          console.log('✅ Auto-detected as inbound call (direction field was missing)');
        } else {
          (payload as unknown as Record<string, unknown>).direction = 'outbound';
          console.log('✅ Auto-detected as outbound call (direction field was missing)');
        }
      }

      console.log('✅ Payload validation passed');
      console.log('📞 Call Direction:', payload.direction);
      console.log('🆔 Call Identifier (uuid/call_id/ref_id):', callIdentifier);
      console.log('📞 Caller Number:', payload.caller_id_number);
      console.log('📞 Called Number:', payload.call_to_number);
      console.log('📊 Call Status:', payload.call_status);
      console.log('📊 Hangup Cause:', payload.hangup_cause);
      console.log('⏱️ Duration:', payload.duration);
      console.log('💰 Billsec:', payload.billsec);
      console.log('🎙️ Recording URL:', payload.recording_url);

      // NEW: Fire real-time status updates (ringing, answered, etc.)
      await TataTeleService.emitRealtimeCallStatus(payload as unknown as Record<string, unknown>, organization.id);

      // Process the webhook
      await TataTeleService.processWebhook(payload, organization.id);

      console.log('✅ Successfully processed Tata Tele webhook');
      console.log('📞 ========== WEBHOOK PROCESSING COMPLETE ==========\n');
      res.status(200).json({ success: true, message: 'Webhook processed successfully' });

    } catch (error) {
      console.error('💥 Tata Tele webhook error:', error);
      console.error('💥 Error Stack:', error instanceof Error ? error.stack : 'No stack trace');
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
        campaignId,
        campaignName
      } = req.body;

      console.log('📞 [TataTeleController] Initiating outbound call:', {
        organizationToken: organizationToken ? '***' : 'missing',
        leadId: leadId || 'none',
        phoneNumber: phoneNumber ? '***' : 'missing',
        agentId: agentId ? '***' : 'missing',
        campaignId: campaignId || 'none',
        campaignName: campaignName || 'none'
      });

      // Validate required fields
      if (!organizationToken || !phoneNumber || !agentId) {
        console.error('❌ [TataTeleController] Missing required fields:', {
          organizationToken: !!organizationToken,
          phoneNumber: !!phoneNumber,
          agentId: !!agentId
        });
        res.status(400).json({
          error: 'Missing required fields',
          message: 'organizationToken, phoneNumber, and agentId are required'
        });
        return;
      }

      console.log('✅ [TataTeleController] All required fields present, calling service...');

      const request: CallInitiationRequest = {
        organizationToken,
        leadId,
        phoneNumber,
        agentId,
        campaignId,
        campaignName
      };

      const result: CallInitiationResponse = await TataTeleService.initiateOutboundCall(request);

      console.log('📤 [TataTeleController] Service returned result:', {
        success: result.success,
        callId: result.callId,
        message: result.message,
        error: result.error
      });

      if (result.success) {
        console.log('✅ [TataTeleController] Call initiated successfully:', result.callId);
        res.status(200).json(result);
      } else {
        console.error('❌ [TataTeleController] Call initiation failed:', result.message);
        res.status(400).json(result);
      }

    } catch (error) {
      console.error('💥 Initiate call error:', error);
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
      const { limit = 50 } = req.query;

      console.log('📊 Fetching call logs for organization:', organizationToken);

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      const callLogs = await TataTeleService.getCallLogs(organization.id, Number(limit));

      console.log('✅ Retrieved call logs:', callLogs.length);
      res.status(200).json({
        success: true,
        data: callLogs,
        count: callLogs.length
      });

    } catch (error) {
      console.error('💥 Get call logs error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Update call outcome
   */
  static async updateCallOutcome(req: Request, res: Response): Promise<void> {
    try {
      const { callId } = req.params;
      const { outcome, notes } = req.body;

      console.log('📝 Updating call outcome:', { callId, outcome, notes });

      // Validate required fields
      if (!callId || !outcome) {
        res.status(400).json({
          error: 'Missing required fields',
          message: 'callId and outcome are required'
        });
        return;
      }

      // Validate outcome values
      const validOutcomes = ['interested', 'not_interested', 'callback_requested', 'wrong_number', 'no_response', 'other'];
      if (!validOutcomes.includes(outcome)) {
        res.status(400).json({
          error: 'Invalid outcome',
          message: `Outcome must be one of: ${validOutcomes.join(', ')}`
        });
        return;
      }

      const success = await TataTeleService.updateCallOutcome(callId, outcome, notes);

      if (success) {
        console.log('✅ Call outcome updated successfully');
        res.status(200).json({
          success: true,
          message: 'Call outcome updated successfully'
        });
      } else {
        console.error('❌ Failed to update call outcome');
        res.status(500).json({
          success: false,
          message: 'Failed to update call outcome'
        });
      }

    } catch (error) {
      console.error('💥 Update call outcome error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Get available agents for call routing
   */
  static async getAvailableAgents(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;

      console.log('👥 Fetching available agents for organization:', organizationToken);

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        console.error("Org error:", orgError);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      console.log(`✅ [TataTeleController] Found organization: ${organization.name} (${organization.id})`);

      const availableAgents = await TataTeleService.getAvailableAgents(organization.id);

      console.log('✅ Retrieved available agents:', availableAgents.length);
      res.status(200).json({
        success: true,
        data: availableAgents,
        count: availableAgents.length
      });

    } catch (error) {
      console.error('💥 Get available agents error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Update agent availability status
   */
  static async updateAgentAvailability(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      const { agentId, isAvailable } = req.body;

      console.log('🔄 Updating agent availability:', { organizationToken, agentId, isAvailable });

      // Validate required fields
      if (!organizationToken || !agentId || typeof isAvailable !== 'boolean') {
        res.status(400).json({
          error: 'Missing required fields',
          message: 'organizationToken, agentId, and isAvailable are required'
        });
        return;
      }

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Update agent availability
      const { error: updateError } = await supabase
        .from('users')
        .update({
          is_available_for_calls: isAvailable,
          last_seen: new Date().toISOString(),
          current_call_id: isAvailable ? null : undefined // Clear current call if making unavailable
        })
        .eq('id', agentId)
        .eq('organization_id', organization.id)
        .eq('role', 'agent');

      if (updateError) {
        console.error('❌ Error updating agent availability:', updateError);
        res.status(500).json({
          success: false,
          message: 'Failed to update agent availability'
        });
        return;
      }

      console.log('✅ Agent availability updated successfully');
      res.status(200).json({
        success: true,
        message: 'Agent availability updated successfully'
      });

    } catch (error) {
      console.error('💥 Update agent availability error:', error);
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
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Create routing request
      const routingRequest: CallRoutingRequest = {
        organizationToken: organizationToken || '',
        incomingNumber: incomingNumber || '',
        callerNumber: callerNumber || ''
      };

      console.log('📞 Routing request details:', routingRequest);

      // Generate call ID for routing
      const callId = `tt_inbound_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Assign call to available agent
      const routingResult = await TataTeleService.assignCallToAgent(organization.id, callId);

      // Create routing response
      const routingResponse: CallRoutingResponse = {
        success: routingResult.success,
        agentId: routingResult.agentId,
        agentName: routingResult.agentName,
        agentNumber: routingResult.agentNumber,
        message: routingResult.success ? 'Call routed successfully' : 'No available agents, routing to voicemail'
      };

      if (routingResponse.success) {
        console.log('✅ Call routed successfully to agent:', routingResponse.agentName);
        res.status(200).json(routingResponse);
      } else {
        console.log('⚠️ No available agents, routing to voicemail');
        res.status(200).json(routingResponse);
      }

    } catch (error) {
      console.error('💥 Call routing error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Test webhook endpoint
   */
  static async testWebhook(req: Request, res: Response): Promise<void> {
    try {
      console.log('🧪 Testing Tata Tele webhook endpoint');
      console.log('📊 Request body:', JSON.stringify(req.body, null, 2));

      res.status(200).json({
        success: true,
        message: 'Tata Tele webhook test successful',
        timestamp: new Date().toISOString(),
        received_data: req.body
      });
    } catch (error) {
      console.error('💥 Test webhook error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async testConnection(req: Request, res: Response): Promise<void> {
    try {
      console.log('🔍 Received test connection request body:', JSON.stringify(req.body, null, 2));
      const { organizationToken, apiKey, apiSecret, accountId, phoneNumber } = req.body;

      if (!organizationToken || !apiKey || !apiSecret || !accountId || !phoneNumber) {
        res.status(400).json({
          success: false,
          message: 'Missing required parameters'
        });
        return;
      }

      // Test the Tata Tele API credentials
      const result = await TataTeleService.testConnection({
        organizationToken,
        apiKey,
        apiSecret,
        accountId,
        phoneNumber
      });

      res.status(result.success ? 200 : 400).json(result);

    } catch (error) {
      console.error('💥 Test connection error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }
}


// IVRWale Controller
// Handles HTTP requests for IVRWale integration webhook and api connections

import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { IVRWaleService, IVRWaleWebhookPayload } from '../services/ivrwaleService.js';
import { CustomRequest } from '../middleware/auth.js';
import { CallLogScopeService } from '../services/callLogScopeService.js';
import axios from 'axios';

export class IVRWaleController {
  /**
   * List IVRWale call logs for the authenticated organization
   */
  static async listCalls(req: CustomRequest, res: Response): Promise<void | Response> {
    try {
      const organizationId = req.organizationId;
      const userRole = req.userRole;
      const userId = req.userId;

      if (!organizationId || !userId || !userRole) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const {
        status,
        callType,
        agentId,
        leadId,
        searchTerm,
        startDate,
        endDate,
        page = 1,
        limit = 50,
        sortField = 'call_start_time',
        sortOrder = 'desc',
      } = req.query;

      let query = supabase
        .from('call_logs')
        .select('*, users!call_logs_agent_id_fkey(name, phone), leads!left(phone)', { count: 'exact' })
        .eq('organization_id', organizationId)
        .eq('calling_platform', 'ivrwale');

      // Status filter
      if (status) {
        let statusValues: string[];
        if (Array.isArray(status)) {
          statusValues = status.map(String);
        } else {
          statusValues = String(status).split(',').map((s) => s.trim()).filter(Boolean);
        }
        if (statusValues.length === 1 && statusValues[0] === 'missed') {
          statusValues = ['missed', 'no_answer', 'busy'];
        }
        if (statusValues.length === 1) {
          query = query.eq('call_status', statusValues[0]);
        } else if (statusValues.length > 1) {
          query = query.in('call_status', statusValues);
        }
      }

      // Call type filter
      if (callType && callType !== 'all') {
        query = query.eq('call_type', callType);
      }

      const scopedUserIds =
        userRole !== 'administrator' && userRole !== 'organization'
          ? await CallLogScopeService.resolveScopedUserIds(organizationId, userId)
          : null;

      if (scopedUserIds) {
        query = CallLogScopeService.applyAgentScopeToQuery(query, scopedUserIds);
      }

      if (agentId) query = query.eq('agent_id', agentId);
      if (leadId) query = query.eq('lead_id', leadId);

      // Date range
      if (startDate) query = query.gte('call_start_time', startDate);
      if (endDate) query = query.lte('call_start_time', `${endDate}T23:59:59`);

      // Search
      if (searchTerm) {
        query = query.or(`caller_number.ilike.%${searchTerm}%,called_number.ilike.%${searchTerm}%,tata_agent_name.ilike.%${searchTerm}%`);
      }

      // Pagination
      const from = (Number(page) - 1) * Number(limit);
      const to = from + Number(limit) - 1;

      const { data, count, error } = await query
        .order(String(sortField), { ascending: sortOrder === 'asc' })
        .range(from, to);

      if (error) throw error;

      console.log('[IVRWaleController] listCalls result:', { count, dataLength: data?.length });

      return res.json({ success: true, data, count });
    } catch (error) {
      return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Handle incoming Inbound Call Webhook from IVRWale
   */
  static async handleWebhook(req: Request, res: Response): Promise<void> {
    try {
      // Support GET query parameters as payload if method is GET, otherwise use body
      const payload: IVRWaleWebhookPayload = req.method === 'GET'
        ? (req.query as unknown as IVRWaleWebhookPayload)
        : (req.body || {});

      // 1. Resolve and Validate Webhook Secret Token
      // Check path params, headers, query params, and body for the webhook token
      const secretToken = (
        req.params.token ||
        req.headers['x-webhook-token'] ||
        req.headers['webhook-token'] ||
        req.headers['x-webhook-secret'] ||
        req.headers['webhook-secret'] ||
        req.headers['token'] ||
        req.query.token ||
        req.query.webhook_token ||
        req.query.webhook_secret ||
        payload?.token ||
        payload?.webhook_token ||
        payload?.webhookToken ||
        payload?.webhook_secret
      ) as string | undefined;

      if (!secretToken) {
        console.error('❌ [IVRWaleController] Unauthorized webhook request: Missing webhook secret token');
        res.status(401).json({ error: 'Unauthorized: Missing webhook secret token' });
        return;
      }

      // Query active platform configurations in supabase
      // Match secretToken against either webhook_secret or api_token
      const { data: platform, error: platformError } = await supabase
        .from('calling_platforms')
        .select('organization_id')
        .or(`webhook_secret.eq.${secretToken},api_token.eq.${secretToken}`)
        .eq('provider', 'ivrwale')
        .eq('status', 'Active')
        .maybeSingle();

      if (platformError || !platform) {
        console.error(`❌ [IVRWaleController] Unauthorized webhook request: Invalid webhook secret token (${secretToken}) or inactive platform`);
        res.status(401).json({ error: 'Unauthorized: Invalid webhook secret token or inactive platform configuration' });
        return;
      }

      // 2. Delegate processing to service
      await IVRWaleService.processWebhook(payload, platform.organization_id);

      res.status(200).json({ success: true, message: 'Webhook processed successfully' });
    } catch (err) {
      console.error('💥 [IVRWaleController] Webhook handling error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Test connection with IVRWale API credentials
   */
  static async testConnection(req: Request, res: Response): Promise<void> {
    try {
      const { api_token } = req.body;

      if (!api_token) {
        res.status(400).json({
          success: false,
          message: 'Missing API Token'
        });
        return;
      }

      // Call IVRWale GET Calls API to validate token
      const url = `http://198.56.17.9/api/calls?token=${encodeURIComponent(api_token)}`;
      const response = await axios.get(url, { timeout: 8000 });

      // If it doesn't throw a network error and returns successfully
      if (response.status === 200) {
        res.status(200).json({
          success: true,
          message: 'Connection with IVRWale verified successfully!'
        });
      } else {
        res.status(400).json({
          success: false,
          message: `API connection failed with status code ${response.status}`
        });
      }
    } catch (err: unknown) {
      console.error('💥 [IVRWaleController] Connection test error:', err);
      const errorMessage = err instanceof Error ? err.message : String(err);
      res.status(400).json({
        success: false,
        message: `API connection failed: ${errorMessage}`
      });
    }
  }

  /**
   * Trigger manual API sync for call logs
   */
  static async triggerSync(req: Request, res: Response): Promise<void> {
    try {
      const organizationId = (req.body.organizationId || req.headers['x-organization-id'] || req.headers['x-user-id']) as string | undefined;

      if (!organizationId) {
        res.status(400).json({
          success: false,
          message: 'Missing Organization ID'
        });
        return;
      }

      // Fetch the active IVRWale configuration
      const { data: platform, error } = await supabase
        .from('calling_platforms')
        .select('api_token')
        .eq('organization_id', organizationId)
        .eq('provider', 'ivrwale')
        .eq('status', 'Active')
        .maybeSingle();

      if (error || !platform || !platform.api_token) {
        res.status(400).json({
          success: false,
          message: 'No active IVRWale configuration found'
        });
        return;
      }

      // Run sync
      await IVRWaleService.syncMissingCalls(organizationId, platform.api_token);

      res.status(200).json({
        success: true,
        message: 'Calls synchronized successfully!'
      });
    } catch (err: unknown) {
      console.error('💥 [IVRWaleController] Manual sync error:', err);
      const errorMessage = err instanceof Error ? err.message : String(err);
      res.status(500).json({
        success: false,
        message: `Sync failed: ${errorMessage}`
      });
    }
  }

  /**
   * Temporary debug endpoint to check DB state
   */
  static async debugDb(req: Request, res: Response): Promise<void> {
    try {
      const { data, error } = await supabase
        .from('calling_platforms')
        .select('*');

      res.status(200).json({ success: true, data, error });
    } catch (err: unknown) {
      res.status(500).json({ success: false, error: String(err) });
    }
  }
}

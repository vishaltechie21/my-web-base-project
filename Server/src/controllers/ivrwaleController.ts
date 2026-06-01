// IVRWale Controller
// Handles HTTP requests for IVRWale integration webhook and api connections

import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { IVRWaleService, IVRWaleWebhookPayload } from '../services/ivrwaleService.js';
import axios from 'axios';

export class IVRWaleController {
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

      console.log(`📞 [IVRWaleController] Incoming Webhook [${req.method}] - Token: ${secretToken || 'None'}`);
      if (req.method === 'GET') {
        console.log(`🔍 [IVRWaleController] GET Params:`, req.query);
      } else {
        console.log(`🔍 [IVRWaleController] POST Body:`, req.body);
      }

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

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
      const payload: IVRWaleWebhookPayload = req.body;

      // 1. Resolve and Validate Webhook Secret Token
      // Check headers, query params, and body for the webhook_secret token
      const secretToken = (
        req.headers['x-webhook-token'] ||
        req.headers['webhook-token'] ||
        req.headers['token'] ||
        req.query.token ||
        payload.token ||
        payload.webhook_secret
      ) as string | undefined;

      if (!secretToken) {
        console.error('❌ [IVRWaleController] Unauthorized webhook request: Missing webhook secret token');
        res.status(401).json({ error: 'Unauthorized: Missing webhook secret token' });
        return;
      }

      // Query active platform configurations in supabase
      const { data: platform, error: platformError } = await supabase
        .from('calling_platforms')
        .select('organization_id')
        .eq('webhook_secret', secretToken)
        .eq('provider', 'ivrwale')
        .eq('status', 'Active')
        .maybeSingle();

      if (platformError || !platform) {
        console.error('❌ [IVRWaleController] Unauthorized webhook request: Invalid webhook secret token or inactive platform');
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
}

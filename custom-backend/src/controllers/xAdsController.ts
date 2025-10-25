// costume-backend/src/controllers/xAdsController.ts
import { Request, Response } from 'express';
import { API_CONFIG } from '../config/constants.js';

export class XAdsController {
  // Health
  static async healthCheck(_req: Request, res: Response): Promise<void> {
    res.json({ ok: true, service: 'x-ads', version: API_CONFIG.X_ADS.API_VERSION });
  }

  // OAuth2 PKCE token exchange proxy
  static async exchangeToken(req: Request, res: Response): Promise<void> {
    try {
      const { code, redirect_uri, code_verifier, client_id } = req.body || {};
      if (!code || !redirect_uri || !code_verifier || !client_id) {
        res.status(400).json({ error: 'Missing required fields: code, redirect_uri, code_verifier, client_id' });
        return;
      }

      const resp = await fetch(`${API_CONFIG.X_ADS.BASE_URL}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id,
          code,
          redirect_uri,
          code_verifier,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        res.status(resp.status).json(data);
        return;
      }
      res.json(data);
    } catch (e: unknown) {
      res.status(500).json({ error: e instanceof Error ? e.message : 'Unknown error' });
    }
  }

  // Placeholder: X Ads API calls typically require OAuth 1.0a; proxy server-side when creds available
  static async fetchAccounts(_req: Request, res: Response): Promise<void> {
    res.status(501).json({ error: 'Not implemented: X Ads accounts require OAuth 1.0a server-side integration.' });
  }

  static async fetchCampaigns(_req: Request, res: Response): Promise<void> {
    res.status(501).json({ error: 'Not implemented: X Ads campaigns require OAuth 1.0a server-side integration.' });
  }

  static async fetchLeads(_req: Request, res: Response): Promise<void> {
    res.status(501).json({ error: 'Not implemented: X Ads leads require OAuth 1.0a server-side integration.' });
  }
}
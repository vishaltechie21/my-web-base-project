import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class FacebookLeadAdsController {
  // Fetch Facebook Lead Ads leads
  static async fetchLeads(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken, accountId, startDate, endDate } = req.body;

      if (!accessToken || !accountId) {
        res.status(400).json({ error: 'Access token and account ID are required' });
        return;
      }

      console.log('🔄 Backend: Processing Facebook Lead Ads fetch request...');
      console.log('📊 Account ID:', accountId);
      console.log('📅 Date range:', startDate || 'default', 'to', endDate || 'default');

      // Import MetaAdsAPI dynamically to avoid circular dependencies
      const { MetaAdsAPI } = await import('../services/metaAdsService.js');
      const metaAdsAPI = new MetaAdsAPI();

      // Fetch leads from Facebook Lead Ads API
      const leads = await metaAdsAPI.getLeads(accessToken, accountId, startDate, endDate);

      console.log('✅ Backend: Successfully fetched', leads.length, 'Facebook leads');
      res.json({ 
        success: true, 
        leads: leads,
        count: leads.length,
        message: `Successfully fetched ${leads.length} Facebook leads`
      });

    } catch (error) {
      console.error('❌ Backend: Error in Facebook leads fetch endpoint:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Fetch Facebook Lead Forms
  static async fetchLeadForms(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken, accountId } = req.body;

      if (!accessToken || !accountId) {
        res.status(400).json({ error: 'Access token and account ID are required' });
        return;
      }

      console.log('🔄 Backend: Processing Facebook Lead Forms fetch request...');
      console.log('📊 Account ID:', accountId);

      // Import MetaAdsAPI dynamically to avoid circular dependencies
      const { MetaAdsAPI } = await import('../services/metaAdsService.js');
      const metaAdsAPI = new MetaAdsAPI();

      // Fetch lead forms from Facebook Graph API
      const leadForms = await metaAdsAPI.getLeadForms(accessToken, accountId);

      console.log('✅ Backend: Successfully fetched', leadForms.length, 'lead forms');
      res.json({ 
        success: true, 
        leadForms: leadForms,
        count: leadForms.length,
        message: `Successfully fetched ${leadForms.length} lead forms`
      });

    } catch (error) {
      console.error('❌ Backend: Error in Facebook lead forms fetch endpoint:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Health check
  static async healthCheck(req: Request, res: Response): Promise<void> {
    res.json({ 
      status: 'healthy', 
      service: 'Facebook Lead Ads API',
      timestamp: new Date().toISOString()
    });
  }
}

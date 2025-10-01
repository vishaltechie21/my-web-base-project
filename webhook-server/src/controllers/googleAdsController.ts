import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { API_CONFIG } from '../config/constants.js';
import { GoogleAdsAPI } from '../services/googleAdsService.js';

export class GoogleAdsController {
  // Fetch Google Ads accounts
  static async fetchAccounts(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken, userId } = req.body;

      if (!accessToken || !userId) {
        res.status(400).json({ error: 'Access token and user ID are required' });
        return;
      }

      console.log('🔄 Backend: Processing Google Ads account fetch request...');
      console.log('👤 User ID:', userId);

      // Fetch Google Ads accounts
      const accounts = await GoogleAdsAPI.getAccounts(accessToken);

      if (accounts.length === 0) {
        res.status(404).json({ error: 'No Google Ads accounts found' });
        return;
      }

      // Use the first account (or let user choose in the future)
      const selectedAccount = accounts[0]!;
      console.log('📊 Backend: Selected account:', selectedAccount);

      // Update the pending account in database
      const { error: updateError } = await supabase
        .from('ad_accounts')
        .update({
          account_id: selectedAccount.customerId,
          account_name: selectedAccount.descriptiveName,
          platform_data: {
            customer_id: selectedAccount.customerId,
            currency: selectedAccount.currencyCode,
            timezone: selectedAccount.timeZone,
            manager: selectedAccount.manager,
            status: 'active',
            accounts_fetched: true
          }
        })
        .eq('user_id', userId)
        .eq('platform', 'google_ads')
        .eq('account_id', 'pending');

      if (updateError) {
        console.error('❌ Backend: Database update error:', updateError);
        res.status(500).json({ error: 'Failed to update account in database' });
        return;
      }

      console.log('✅ Backend: Successfully updated account in database');
      res.json({ 
        success: true, 
        account: selectedAccount,
        message: 'Account details fetched and updated successfully'
      });

    } catch (error) {
      console.error('❌ Backend: Error in fetch-accounts endpoint:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Fetch Google Ads leads
  static async fetchLeads(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken, customerId, startDate, endDate } = req.body;

      if (!accessToken || !customerId) {
        res.status(400).json({ error: 'Access token and customer ID are required' });
        return;
      }

      console.log('🔄 Backend: Processing Google Ads leads fetch request...');
      console.log('📊 Customer ID:', customerId);
      console.log('📅 Date range:', startDate || 'default', 'to', endDate || 'default');

      // Fetch leads from Google Ads API
      const leads = await GoogleAdsAPI.getLeads(accessToken, customerId, startDate, endDate);

      console.log('✅ Backend: Successfully fetched', leads.length, 'leads');
      res.json({ 
        success: true, 
        leads: leads,
        count: leads.length,
        message: `Successfully fetched ${leads.length} leads`
      });

    } catch (error) {
      console.error('❌ Backend: Error in fetch-leads endpoint:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Health check
  static async healthCheck(req: Request, res: Response): Promise<void> {
    res.json({ 
      status: 'OK', 
      message: 'Google Ads Webhook Server is running',
      timestamp: new Date().toISOString()
    });
  }

  // Debug configuration
  static async debugConfig(req: Request, res: Response): Promise<void> {
    res.json({
      developerTokenConfigured: !!API_CONFIG.GOOGLE_ADS.DEVELOPER_TOKEN,
      developerTokenLength: API_CONFIG.GOOGLE_ADS.DEVELOPER_TOKEN?.length || 0,
      developerTokenPreview: API_CONFIG.GOOGLE_ADS.DEVELOPER_TOKEN ? `${API_CONFIG.GOOGLE_ADS.DEVELOPER_TOKEN.substring(0, 8)}...` : 'Not configured',
      timestamp: new Date().toISOString()
    });
  }
}

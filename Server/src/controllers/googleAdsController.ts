import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { API_CONFIG } from '../config/constants.js';
import { GoogleAdsAPI } from '../services/googleAdsService.js';

export class GoogleAdsController {
  // Fetch Google Ads accounts
  static async fetchAccounts(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken, userId, selectedCustomerId } = req.body;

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

      console.log(`📊 Backend: Found ${accounts.length} account(s)`);

      // If only one account, auto-select it
      // If multiple accounts, return all for user selection
      if (accounts.length === 1) {
        const selectedAccount = accounts[0]!;
        console.log('📊 Backend: Auto-selecting single account:', selectedAccount);

        // Check if account already exists
        const { data: existingAccount } = await supabase
          .from('ad_accounts')
          .select('id')
          .eq('user_id', userId)
          .eq('platform', 'google_ads')
          .eq('account_id', selectedAccount.customerId)
          .single();

        if (existingAccount) {
          // Account already exists, update it
          console.log('📊 Backend: Account already exists, updating existing record');
          const { error: updateError } = await supabase
            .from('ad_accounts')
            .update({
              account_name: selectedAccount.descriptiveName,
              platform_data: {
                customer_id: selectedAccount.customerId,
                currency: selectedAccount.currencyCode,
                timezone: selectedAccount.timeZone,
                manager: selectedAccount.manager,
                status: 'active',
                accounts_fetched: true
              },
              is_active: true
            })
            .eq('id', existingAccount.id);

          if (updateError) {
            console.error('❌ Backend: Database update error:', updateError);
            res.status(500).json({ error: 'Failed to update account in database' });
            return;
          }

          // Delete the pending account if it exists
          await supabase
            .from('ad_accounts')
            .delete()
            .eq('user_id', userId)
            .eq('platform', 'google_ads')
            .eq('account_id', 'pending');
        } else {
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
              },
              is_active: true
            })
            .eq('user_id', userId)
            .eq('platform', 'google_ads')
            .eq('account_id', 'pending');

          if (updateError) {
            console.error('❌ Backend: Database update error:', updateError);
            res.status(500).json({ error: 'Failed to update account in database' });
            return;
          }
        }

        console.log('✅ Backend: Successfully updated account in database');
        res.json({ 
          success: true, 
          account: selectedAccount,
          accounts: accounts, // Include all accounts for consistency
          message: 'Account details fetched and updated successfully'
        });
      } else {
        // Multiple accounts found
        if (selectedCustomerId) {
          // User has selected an account
          const selectedAccount = accounts.find(acc => acc.customerId === selectedCustomerId);
          
          if (!selectedAccount) {
            res.status(400).json({ error: `Selected account ${selectedCustomerId} not found in available accounts` });
            return;
          }

          console.log('📊 Backend: User selected account:', selectedAccount);

          // Check if account already exists
          const { data: existingAccount } = await supabase
            .from('ad_accounts')
            .select('id')
            .eq('user_id', userId)
            .eq('platform', 'google_ads')
            .eq('account_id', selectedAccount.customerId)
            .single();

          if (existingAccount) {
            // Account already exists, update it
            console.log('📊 Backend: Account already exists, updating existing record');
            const { error: updateError } = await supabase
              .from('ad_accounts')
              .update({
                account_name: selectedAccount.descriptiveName,
                platform_data: {
                  customer_id: selectedAccount.customerId,
                  currency: selectedAccount.currencyCode,
                  timezone: selectedAccount.timeZone,
                  manager: selectedAccount.manager,
                  status: 'active',
                  accounts_fetched: true
                },
                is_active: true
              })
              .eq('id', existingAccount.id);

            if (updateError) {
              console.error('❌ Backend: Database update error:', updateError);
              res.status(500).json({ error: 'Failed to update account in database' });
              return;
            }

            // Delete the pending account if it exists
            await supabase
              .from('ad_accounts')
              .delete()
              .eq('user_id', userId)
              .eq('platform', 'google_ads')
              .eq('account_id', 'pending');
          } else {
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
                },
                is_active: true
              })
              .eq('user_id', userId)
              .eq('platform', 'google_ads')
              .eq('account_id', 'pending');

            if (updateError) {
              console.error('❌ Backend: Database update error:', updateError);
              res.status(500).json({ error: 'Failed to update account in database' });
              return;
            }
          }

          console.log('✅ Backend: Successfully updated selected account in database');
          res.json({ 
            success: true, 
            account: selectedAccount,
            message: 'Selected account connected successfully'
          });
        } else {
          // Return all accounts for user selection
          console.log('📊 Backend: Multiple accounts found, returning all for user selection');
          res.json({ 
            success: true, 
            accounts: accounts,
            requiresSelection: true,
            message: `Found ${accounts.length} Google Ads accounts. Please select one to connect.`
          });
        }
      }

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

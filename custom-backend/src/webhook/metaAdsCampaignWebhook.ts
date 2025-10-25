import { Request, Response } from 'express';
import { createHmac } from 'crypto';
import { supabase } from '../config/database.js';
import { FacebookLeadAdsWebhook } from './facebookLeadAdsWebhook.js';
import { MetaAdsAPI } from '../services/metaAdsService.js';
import { notifyNewLeadToOrganization } from '../services/notificationService.js';

// Meta Ads webhook data types
interface MetaAdsWebhookEntry {
  id: string;
  time: number;
  changes: MetaAdsWebhookChange[];
}

interface MetaAdsWebhookChange {
  field: string;
  value: {
    campaign_id?: string;
    status?: string;
    ad_id?: string;
    adset_id?: string;
    leadgen_form_id?: string;
  };
}

interface MetaAdsWebhookBody {
  object: string;
  entry: MetaAdsWebhookEntry[];
}

export class MetaAdsCampaignWebhook {
  private static readonly VERIFY_TOKEN = process.env.META_ADS_VERIFY_TOKEN || 'meta_ads_webhook_token_123';
  private static readonly APP_SECRET = process.env.META_ADS_APP_SECRET || '';

  /**
   * Webhook verification (GET /webhook/meta-ads/campaigns)
   */
  static async verifyWebhook(req: Request, res: Response): Promise<void> {
    const mode = req.query['hub.mode'] as string;
    const token = req.query['hub.verify_token'] as string;
    const challenge = req.query['hub.challenge'] as string;

    console.log('Meta Ads webhook verification request:', { mode, token, challenge });

    if (mode === 'subscribe' && token === MetaAdsCampaignWebhook.VERIFY_TOKEN) {
      console.log('✅ Meta Ads webhook verified successfully!');
      res.status(200).send(challenge);
    } else {
      console.log('❌ Meta Ads webhook verification failed');
      res.sendStatus(403);
    }
  }

  /**
   * Handle Meta Ads campaign webhook events (POST /webhook/meta-ads/campaigns)
   */
  static async handleWebhook(req: Request, res: Response): Promise<void> {
    try {
      const body = req.body as MetaAdsWebhookBody;
      const signature = req.headers['x-hub-signature-256'] as string;
      
      console.log('=== META ADS CAMPAIGN WEBHOOK RECEIVED ===');
      console.log('Timestamp:', new Date().toISOString());
      console.log('Body:', JSON.stringify(body, null, 2));

      // Verify signature
      if (signature && MetaAdsCampaignWebhook.APP_SECRET) {
        const elements = signature.split('=');
        const method = elements[0];
        const signatureHash = elements[1];
        const expectedHash = createHmac('sha256', MetaAdsCampaignWebhook.APP_SECRET)
          .update(JSON.stringify(body))
          .digest('hex');

        if (method !== 'sha256' || signatureHash !== expectedHash) {
          console.error('❌ Invalid signature');
          res.sendStatus(401);
          return;
        } else {
          console.log('✅ Signature verified successfully');
        }
      }

      // Process campaign events
      if (body.object === 'ad_account') {
        console.log('📄 Processing Meta Ads account object');
        body.entry.forEach((entry: MetaAdsWebhookEntry, entryIndex: number) => {
          console.log(`📝 Processing entry ${entryIndex}:`, entry.id);
          entry.changes.forEach((change: MetaAdsWebhookChange, changeIndex: number) => {
            console.log(`🔄 Processing change ${changeIndex}:`, change.field);
            
            // Handle campaign status changes
            if (change.field === 'campaigns' && change.value.status === 'ACTIVE' && change.value.campaign_id) {
              const campaignId = change.value.campaign_id;
              console.log(`🎯 NEW ACTIVE CAMPAIGN DETECTED: ${campaignId}`);
              
              // Process the campaign asynchronously
              this.processActiveCampaign(campaignId).catch(err => {
                console.error(`❌ Error processing campaign ${campaignId}:`, err);
              });
            }
            
            // Handle ad set changes with leadgen forms
            if (change.field === 'adsets' && change.value.leadgen_form_id && change.value.adset_id) {
              const adsetId = change.value.adset_id;
              const leadgenFormId = change.value.leadgen_form_id;
              console.log(`🎯 NEW LEADGEN FORM DETECTED IN ADSET: ${adsetId} -> ${leadgenFormId}`);
              
              // Process the leadgen form asynchronously
              this.processLeadgenForm(adsetId, leadgenFormId).catch(err => {
                console.error(`❌ Error processing leadgen form ${leadgenFormId}:`, err);
              });
            }
          });
        });
      }

      console.log('=== META ADS WEBHOOK PROCESSING COMPLETE ===');
      res.status(200).send('EVENT_RECEIVED');

    } catch (error) {
      console.error('💥 Meta Ads webhook error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Handle Meta Ads webhook with organization context (POST /webhook/meta-ads/campaigns/:organizationToken)
   */
  static async handleWebhookByOrganization(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      console.log('📥 Received Meta Ads webhook for organization:', organizationToken);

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

      console.log("🏢 Organization found:", organization.name);

      const body = req.body as MetaAdsWebhookBody;
      const signature = req.headers['x-hub-signature-256'] as string;
      
      console.log('=== META ADS CAMPAIGN WEBHOOK RECEIVED FOR ORGANIZATION ===');
      console.log('Organization:', organization.name);
      console.log('Timestamp:', new Date().toISOString());
      console.log('Body:', JSON.stringify(body, null, 2));

      // Verify signature
      if (signature && MetaAdsCampaignWebhook.APP_SECRET) {
        const elements = signature.split('=');
        const method = elements[0];
        const signatureHash = elements[1];
        const expectedHash = createHmac('sha256', MetaAdsCampaignWebhook.APP_SECRET)
          .update(JSON.stringify(body))
          .digest('hex');

        if (method !== 'sha256' || signatureHash !== expectedHash) {
          console.error('❌ Invalid signature');
          res.sendStatus(401);
          return;
        } else {
          console.log('✅ Signature verified successfully');
        }
      }

      // Process campaign events with organization context
      if (body.object === 'ad_account') {
        console.log('📄 Processing Meta Ads account object for organization:', organization.name);
        body.entry.forEach((entry: MetaAdsWebhookEntry, entryIndex: number) => {
          console.log(`📝 Processing entry ${entryIndex}:`, entry.id);
          entry.changes.forEach((change: MetaAdsWebhookChange, changeIndex: number) => {
            console.log(`🔄 Processing change ${changeIndex}:`, change.field);
            
            // Handle campaign status changes
            if (change.field === 'campaigns' && change.value.status === 'ACTIVE' && change.value.campaign_id) {
              const campaignId = change.value.campaign_id;
              console.log(`🎯 NEW ACTIVE CAMPAIGN DETECTED FOR ${organization.name}: ${campaignId}`);
              
              // Process the campaign asynchronously with organization context
              this.processActiveCampaignForOrganization(campaignId, organization.id).catch(err => {
                console.error(`❌ Error processing campaign ${campaignId} for organization ${organization.name}:`, err);
              });
            }
            
            // Handle ad set changes with leadgen forms
            if (change.field === 'adsets' && change.value.leadgen_form_id && change.value.adset_id) {
              const adsetId = change.value.adset_id;
              const leadgenFormId = change.value.leadgen_form_id;
              console.log(`🎯 NEW LEADGEN FORM DETECTED IN ADSET FOR ${organization.name}: ${adsetId} -> ${leadgenFormId}`);
              
              // Process the leadgen form asynchronously with organization context
              this.processLeadgenFormForOrganization(adsetId, leadgenFormId, organization.id).catch(err => {
                console.error(`❌ Error processing leadgen form ${leadgenFormId} for organization ${organization.name}:`, err);
              });
            }
          });
        });
      }

      console.log('=== META ADS WEBHOOK PROCESSING COMPLETE FOR ORGANIZATION ===');
      res.status(200).send('EVENT_RECEIVED');

    } catch (error) {
      console.error('💥 Meta Ads webhook error for organization:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Process active campaign and fetch leads
   */
  private static async processActiveCampaign(campaignId: string): Promise<void> {
    try {
      console.log(`🔍 Processing active campaign: ${campaignId}`);
      
      // Get all Meta Ads accounts
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true);

      if (!adAccounts || adAccounts.length === 0) {
        console.log('⚠️ No active Meta Ads accounts found');
        return;
      }

      // Check each account for the campaign
      for (const account of adAccounts) {
        try {
          const metaAdsAPI = new MetaAdsAPI();
          const campaigns = await metaAdsAPI.getCampaigns(account.access_token, account.account_id);
          const campaign = campaigns.find(c => c.campaignId === campaignId);
          
          if (campaign) {
            console.log(`✅ Found campaign ${campaignId} in account ${account.account_name}`);
            
            // Get campaign details including leadgen form
            const campaignDetails = await this.getCampaignWithLeadgenForm(
              account.access_token, 
              campaignId
            );
            
            if (campaignDetails.leadgenFormId) {
              console.log(`🎯 Campaign has leadgen form: ${campaignDetails.leadgenFormId}`);
              
              // Auto-fetch leads from the form
              await this.autoFetchLeadsForCampaign(
                campaignId, 
                campaignDetails.leadgenFormId,
                account.user_id
              );
            } else {
              console.log(`⚠️ Campaign ${campaignId} has no leadgen form`);
            }
            break;
          }
        } catch (error) {
          console.error(`❌ Error checking account ${account.account_name}:`, error);
        }
      }

    } catch (error) {
      console.error(`❌ Error processing campaign ${campaignId}:`, error);
    }
  }

  /**
   * Process active campaign with organization context
   */
  private static async processActiveCampaignForOrganization(campaignId: string, organizationId: string): Promise<void> {
    try {
      console.log(`🔍 Processing active campaign ${campaignId} for organization ${organizationId}`);
      
      // Get Meta Ads accounts for this organization
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true)
        .eq('user_id', organizationId);

      if (!adAccounts || adAccounts.length === 0) {
        console.log(`⚠️ No active Meta Ads accounts found for organization ${organizationId}`);
        return;
      }

      // Check each account for the campaign
      for (const account of adAccounts) {
        try {
          const metaAdsAPI = new MetaAdsAPI();
          const campaigns = await metaAdsAPI.getCampaigns(account.access_token, account.account_id);
          const campaign = campaigns.find(c => c.campaignId === campaignId);
          
          if (campaign) {
            console.log(`✅ Found campaign ${campaignId} in account ${account.account_name}`);
            
            // Get campaign details including leadgen form
            const campaignDetails = await this.getCampaignWithLeadgenForm(
              account.access_token, 
              campaignId
            );
            
            if (campaignDetails.leadgenFormId) {
              console.log(`🎯 Campaign has leadgen form: ${campaignDetails.leadgenFormId}`);
              
              // Auto-fetch leads from the form with organization context
              await this.autoFetchLeadsForCampaignForOrganization(
                campaignId, 
                campaignDetails.leadgenFormId,
                organizationId
              );
            } else {
              console.log(`⚠️ Campaign ${campaignId} has no leadgen form`);
            }
            break;
          }
        } catch (error) {
          console.error(`❌ Error checking account ${account.account_name}:`, error);
        }
      }

    } catch (error) {
      console.error(`❌ Error processing campaign ${campaignId} for organization ${organizationId}:`, error);
    }
  }

  /**
   * Process leadgen form directly
   */
  private static async processLeadgenForm(adsetId: string, leadgenFormId: string): Promise<void> {
    try {
      console.log(`🔍 Processing leadgen form ${leadgenFormId} from adset ${adsetId}`);
      
      // Get all Meta Ads accounts to find the one with this adset
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true);

      if (!adAccounts || adAccounts.length === 0) {
        console.log('⚠️ No active Meta Ads accounts found');
        return;
      }

      // Check each account for the adset
      for (const account of adAccounts) {
        try {
          // Get adsets for this account
          const response = await fetch(
            `https://graph.facebook.com/v18.0/${account.account_id}/adsets?fields=id,name,leadgen_form_id&access_token=${account.access_token}`
          );
          
          if (response.ok) {
            const data = await response.json();
            const adset = data.data?.find((a: any) => a.id === adsetId);
            
            if (adset) {
              console.log(`✅ Found adset ${adsetId} in account ${account.account_name}`);
              
              // Auto-fetch leads from the form
              await this.autoFetchLeadsForCampaign(
                '', // No specific campaign ID
                leadgenFormId,
                account.user_id
              );
              break;
            }
          }
        } catch (error) {
          console.error(`❌ Error checking account ${account.account_name}:`, error);
        }
      }

    } catch (error) {
      console.error(`❌ Error processing leadgen form ${leadgenFormId}:`, error);
    }
  }

  /**
   * Process leadgen form with organization context
   */
  private static async processLeadgenFormForOrganization(adsetId: string, leadgenFormId: string, organizationId: string): Promise<void> {
    try {
      console.log(`🔍 Processing leadgen form ${leadgenFormId} from adset ${adsetId} for organization ${organizationId}`);
      
      // Get Meta Ads accounts for this organization
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true)
        .eq('user_id', organizationId);

      if (!adAccounts || adAccounts.length === 0) {
        console.log(`⚠️ No active Meta Ads accounts found for organization ${organizationId}`);
        return;
      }

      // Check each account for the adset
      for (const account of adAccounts) {
        try {
          // Get adsets for this account
          const response = await fetch(
            `https://graph.facebook.com/v18.0/${account.account_id}/adsets?fields=id,name,leadgen_form_id&access_token=${account.access_token}`
          );
          
          if (response.ok) {
            const data = await response.json();
            const adset = data.data?.find((a: any) => a.id === adsetId);
            
            if (adset) {
              console.log(`✅ Found adset ${adsetId} in account ${account.account_name} for organization ${organizationId}`);
              
              // Auto-fetch leads from the form with organization context
              await this.autoFetchLeadsForCampaignForOrganization(
                '', // No specific campaign ID
                leadgenFormId,
                organizationId
              );
              break;
            }
          }
        } catch (error) {
          console.error(`❌ Error checking account ${account.account_name} for organization ${organizationId}:`, error);
        }
      }

    } catch (error) {
      console.error(`❌ Error processing leadgen form ${leadgenFormId} for organization ${organizationId}:`, error);
    }
  }

  /**
   * Get campaign details including leadgen form ID
   */
  private static async getCampaignWithLeadgenForm(
    accessToken: string, 
    campaignId: string
  ): Promise<{ campaign: any; leadgenFormId: string | null }> {
    try {
      // Get campaign details
      const response = await fetch(
        `https://graph.facebook.com/v18.0/${campaignId}?fields=id,name,status,objective,created_time&access_token=${accessToken}`
      );
      
      if (!response.ok) {
        throw new Error(`Failed to fetch campaign details: ${response.statusText}`);
      }
      
      const campaign = await response.json();
      
      // Get ad sets for this campaign to find leadgen forms
      const adSetsResponse = await fetch(
        `https://graph.facebook.com/v18.0/${campaignId}/adsets?fields=id,name,leadgen_form_id&access_token=${accessToken}`
      );
      
      let leadgenFormId = null;
      if (adSetsResponse.ok) {
        const adSetsData = await adSetsResponse.json();
        const adSetWithForm = adSetsData.data?.find((adset: any) => adset.leadgen_form_id);
        leadgenFormId = adSetWithForm?.leadgen_form_id || null;
      }
      
      return { campaign, leadgenFormId };
      
    } catch (error) {
      console.error('❌ Error getting campaign with leadgen form:', error);
      return { campaign: null, leadgenFormId: null };
    }
  }

  /**
   * Auto-fetch leads for campaign
   */
  private static async autoFetchLeadsForCampaign(
    campaignId: string, 
    leadgenFormId: string,
    userId: string
  ): Promise<void> {
    try {
      console.log(`🚀 Auto-fetching leads for campaign ${campaignId} from form ${leadgenFormId}`);
      
      // Use existing Facebook lead fetching logic
      await FacebookLeadAdsWebhook.fetchAllLeadsFromFormById(leadgenFormId, 'webhook-fallback');
      
      console.log(`✅ Successfully auto-fetched leads for campaign ${campaignId}`);
      
    } catch (error) {
      console.error(`❌ Error auto-fetching leads for campaign ${campaignId}:`, error);
    }
  }

  /**
   * Auto-fetch leads for campaign with organization context
   */
  private static async autoFetchLeadsForCampaignForOrganization(
    campaignId: string, 
    leadgenFormId: string,
    organizationId: string
  ): Promise<void> {
    try {
      console.log(`🚀 Auto-fetching leads for campaign ${campaignId} from form ${leadgenFormId} for organization ${organizationId}`);
      
      // Use existing Facebook lead fetching logic with organization context
      await FacebookLeadAdsWebhook.fetchAllLeadsFromFormById(leadgenFormId, 'webhook-fallback');
      
      console.log(`✅ Successfully auto-fetched leads for campaign ${campaignId} for organization ${organizationId}`);
      
    } catch (error) {
      console.error(`❌ Error auto-fetching leads for campaign ${campaignId} for organization ${organizationId}:`, error);
    }
  }

  /**
   * Test webhook endpoint
   */
  static async testWebhook(req: Request, res: Response): Promise<void> {
    try {
      console.log('🧪 Meta Ads Campaign Webhook Test');
      
      // Simulate a campaign becoming active
      const testCampaignId = 'test_campaign_123';
      console.log(`🎯 Simulating active campaign: ${testCampaignId}`);
      
      // Process the test campaign
      await MetaAdsCampaignWebhook.processActiveCampaign(testCampaignId);
      
      res.json({
        success: true,
        message: 'Meta Ads Campaign Webhook test completed',
        testCampaignId: testCampaignId
      });
      
    } catch (error) {
      console.error('❌ Meta Ads Campaign Webhook test error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Check token expiration for all Meta Ads accounts
   */
  static async checkTokenExpiration(req: Request, res: Response): Promise<void> {
    try {
      console.log('🔍 Manual token expiration check requested');
      
      const { MetaAdsAPI } = await import('../services/metaAdsService.js');
      const { supabase } = await import('../config/database.js');
      
      // Get all active Meta Ads accounts
      const { data: adAccounts, error: adAccountsError } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true);

      if (adAccountsError) {
        throw new Error(`Database error: ${adAccountsError.message}`);
      }

      const results = [];

      if (adAccounts && adAccounts.length > 0) {
        console.log(`📊 Checking ${adAccounts.length} Meta Ads accounts for token expiration`);
        
        for (const account of adAccounts) {
          try {
            console.log(`\n🔍 Checking token for account: ${account.account_name}`);
            console.log(`   Account ID: ${account.account_id}`);
            console.log(`   Token expires at: ${account.token_expires_at || 'Not set'}`);
            
            // Check token expiration
            const { isExpired, daysUntilExpiry, shouldRefresh } = MetaAdsAPI.checkTokenExpiration(
              account.access_token,
              account.token_expires_at
            );
            
            const accountResult = {
              account_name: account.account_name,
              account_id: account.account_id,
              token_expires_at: account.token_expires_at,
              isExpired,
              daysUntilExpiry,
              shouldRefresh,
              hasRefreshToken: !!account.refresh_token
            };
            
            results.push(accountResult);
            
            if (isExpired) {
              console.log(`❌ TOKEN EXPIRED for ${account.account_name}! Immediate action required.`);
            } else if (shouldRefresh) {
              console.log(`⚠️ Token expires in ${daysUntilExpiry} days for ${account.account_name} - refresh recommended`);
            } else {
              console.log(`✅ Token valid for ${account.account_name} (${daysUntilExpiry} days remaining)`);
            }
          } catch (error) {
            console.error(`❌ Error checking token for ${account.account_name}:`, error);
            results.push({
              account_name: account.account_name,
              account_id: account.account_id,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
          }
        }
      } else {
        console.log('⚠️ No active Meta Ads accounts found for token monitoring');
      }
      
      console.log('🔍 Manual token expiration check complete\n');
      
      res.json({
        success: true,
        message: 'Token expiration check completed',
        accounts: results,
        totalAccounts: adAccounts?.length || 0
      });
      
    } catch (error) {
      console.error('❌ Manual token expiration check error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}

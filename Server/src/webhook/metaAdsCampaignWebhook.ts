import { Request, Response } from 'express';
import { createHmac } from 'crypto';
import { supabase } from '../config/database.js';
import { FacebookLeadAdsWebhook } from './facebookLeadAdsWebhook.js';
import { MetaAdsAPI } from '../services/metaAdsService.js';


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


    if (mode === 'subscribe' && token === MetaAdsCampaignWebhook.VERIFY_TOKEN) {
      res.status(200).send(challenge);
    } else {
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
        }
      }

      // Process campaign events
      if (body.object === 'ad_account') {
        body.entry.forEach((entry: MetaAdsWebhookEntry, entryIndex: number) => {
          entry.changes.forEach((change: MetaAdsWebhookChange, changeIndex: number) => {

            // Handle campaign status changes
            if (change.field === 'campaigns' && change.value.status === 'ACTIVE' && change.value.campaign_id) {
              const campaignId = change.value.campaign_id;

              // Process the campaign asynchronously
              this.processActiveCampaign(campaignId).catch(err => {
                console.error(`❌ Error processing campaign ${campaignId}:`, err);
              });
            }

            // Handle ad set changes with leadgen forms
            if (change.field === 'adsets' && change.value.leadgen_form_id && change.value.adset_id) {
              const adsetId = change.value.adset_id;
              const leadgenFormId = change.value.leadgen_form_id;

              // Process the leadgen form asynchronously
              this.processLeadgenForm(adsetId, leadgenFormId).catch(err => {
                console.error(`❌ Error processing leadgen form ${leadgenFormId}:`, err);
              });
            }
          });
        });
      }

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


      const body = req.body as MetaAdsWebhookBody;
      const signature = req.headers['x-hub-signature-256'] as string;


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
        }
      }

      // Process campaign events with organization context
      if (body.object === 'ad_account') {
        body.entry.forEach((entry: MetaAdsWebhookEntry, entryIndex: number) => {
          entry.changes.forEach((change: MetaAdsWebhookChange, changeIndex: number) => {

            // Handle campaign status changes
            if (change.field === 'campaigns' && change.value.status === 'ACTIVE' && change.value.campaign_id) {
              const campaignId = change.value.campaign_id;

              // Process the campaign asynchronously with organization context
              this.processActiveCampaignForOrganization(campaignId, organization.id).catch(err => {
                console.error(`❌ Error processing campaign ${campaignId} for organization ${organization.name}:`, err);
              });
            }

            // Handle ad set changes with leadgen forms
            if (change.field === 'adsets' && change.value.leadgen_form_id && change.value.adset_id) {
              const adsetId = change.value.adset_id;
              const leadgenFormId = change.value.leadgen_form_id;

              // Process the leadgen form asynchronously with organization context
              this.processLeadgenFormForOrganization(adsetId, leadgenFormId, organization.id).catch(err => {
                console.error(`❌ Error processing leadgen form ${leadgenFormId} for organization ${organization.name}:`, err);
              });
            }
          });
        });
      }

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

      // Get all Meta Ads accounts
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true);

      if (!adAccounts || adAccounts.length === 0) {
        return;
      }

      // Check each account for the campaign
      for (const account of adAccounts) {
        try {
          const metaAdsAPI = new MetaAdsAPI();
          const campaigns = await metaAdsAPI.getCampaigns(account.access_token, account.account_id);
          const campaign = campaigns.find(c => c.campaignId === campaignId);

          if (campaign) {

            // Get campaign details including leadgen form
            const campaignDetails = await this.getCampaignWithLeadgenForm(
              account.access_token,
              campaignId
            );

            if (campaignDetails.leadgenFormId) {

              // Auto-fetch leads from the form
              await this.autoFetchLeadsForCampaign(
                campaignId,
                campaignDetails.leadgenFormId
              );
            } else {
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

      // Get Meta Ads accounts for this organization
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true)
        .eq('user_id', organizationId);

      if (!adAccounts || adAccounts.length === 0) {
        return;
      }

      // Check each account for the campaign
      for (const account of adAccounts) {
        try {
          const metaAdsAPI = new MetaAdsAPI();
          const campaigns = await metaAdsAPI.getCampaigns(account.access_token, account.account_id);
          const campaign = campaigns.find(c => c.campaignId === campaignId);

          if (campaign) {

            // Get campaign details including leadgen form
            const campaignDetails = await this.getCampaignWithLeadgenForm(
              account.access_token,
              campaignId
            );

            if (campaignDetails.leadgenFormId) {

              // Auto-fetch leads from the form with organization context
              await this.autoFetchLeadsForCampaignForOrganization(
                campaignId,
                campaignDetails.leadgenFormId,
                organizationId
              );
            } else {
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

      // Get all Meta Ads accounts to find the one with this adset
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true);

      if (!adAccounts || adAccounts.length === 0) {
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
            const adset = data.data?.find((a: Record<string, unknown>) => a.id === adsetId);

            if (adset) {

              // Auto-fetch leads from the form
              await this.autoFetchLeadsForCampaign(
                '', // No specific campaign ID
                leadgenFormId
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

      // Get Meta Ads accounts for this organization
      const { data: adAccounts } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('platform', 'meta_ads')
        .eq('is_active', true)
        .eq('user_id', organizationId);

      if (!adAccounts || adAccounts.length === 0) {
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
            const adset = data.data?.find((a: Record<string, unknown>) => a.id === adsetId);
            if (adset && (adset as Record<string, unknown>).leadgen_form_id) {
              leadgenFormId = (adset as Record<string, unknown>).leadgen_form_id as string;
            }
            if (adset) {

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
  ): Promise<{ campaign: Record<string, unknown> | null; leadgenFormId: string | null }> {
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
        const adSetWithForm = adSetsData.data?.find((adset: Record<string, unknown>) => adset.leadgen_form_id);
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
    leadgenFormId: string
  ): Promise<void> {
    try {

      // Use existing Facebook lead fetching logic
      await FacebookLeadAdsWebhook.fetchAllLeadsFromFormById(leadgenFormId, 'webhook-fallback');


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

      // Use existing Facebook lead fetching logic with organization context
      await FacebookLeadAdsWebhook.fetchAllLeadsFromFormById(leadgenFormId, 'webhook-fallback');


    } catch (error) {
      console.error(`❌ Error auto-fetching leads for campaign ${campaignId} for organization ${organizationId}:`, error);
    }
  }

  /**
   * Test webhook endpoint
   */
  static async testWebhook(req: Request, res: Response): Promise<void> {
    try {

      // Simulate a campaign becoming active
      const testCampaignId = 'test_campaign_123';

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

        for (const account of adAccounts) {
          try {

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
            } else if (shouldRefresh) {
            } else {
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
      }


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

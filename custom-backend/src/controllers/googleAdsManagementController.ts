import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { GoogleAdsAPI } from '../services/googleAdsService.js';

export class GoogleAdsManagementController {
  // Sync all data for an ad account
  static async syncAllData(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId } = req.body;

      if (!adAccountId) {
        res.status(400).json({ error: 'Ad account ID is required' });
        return;
      }

      console.log('🔄 Backend: Starting full sync for account:', adAccountId);

      // Get ad account details
      const { data: adAccount, error: accountError } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('id', adAccountId)
        .eq('platform', 'google_ads')
        .single();

      if (accountError || !adAccount) {
        res.status(404).json({ error: 'Ad account not found' });
        return;
      }

      // Create sync history record
      const { data: syncRecord } = await supabase
        .from('google_ads_sync_history')
        .insert({
          ad_account_id: adAccountId,
          sync_type: 'all',
          status: 'in_progress',
        })
        .select()
        .single();

      try {
        // Refresh access token if needed
        const accessToken = adAccount.access_token; // TODO: Implement token refresh logic

        const customerId = adAccount.account_id;

        // Sync campaigns
        const campaigns = await GoogleAdsAPI.getCampaignsWithMetrics(accessToken, customerId);
        await this.saveCampaigns(adAccountId, campaigns);

        // Sync ad groups
        const adGroups = await GoogleAdsAPI.getAdGroups(accessToken, customerId);
        await this.saveAdGroups(adAccountId, adGroups);

        // Sync keywords
        const keywords = await GoogleAdsAPI.getKeywordsWithMetrics(accessToken, customerId);
        await this.saveKeywords(adAccountId, keywords);

        // Sync ads
        const ads = await GoogleAdsAPI.getAds(accessToken, customerId);
        await this.saveAds(adAccountId, ads);

        // Sync conversions
        const conversions = await GoogleAdsAPI.getConversionActionsWithMetrics(accessToken, customerId);
        await this.saveConversions(adAccountId, conversions);

        const totalRecords = campaigns.length + adGroups.length + keywords.length + ads.length + conversions.length;

        // Update sync history
        if (syncRecord) {
          await supabase
            .from('google_ads_sync_history')
            .update({
              status: 'completed',
              records_synced: totalRecords,
              completed_at: new Date().toISOString(),
            })
            .eq('id', syncRecord.id);
        }

        // Update last sync timestamp
        await supabase
          .from('ad_accounts')
          .update({ last_sync_at: new Date().toISOString() })
          .eq('id', adAccountId);

        console.log('✅ Backend: Sync completed successfully');
        res.json({
          success: true,
          recordsSynced: totalRecords,
          campaigns: campaigns.length,
          adGroups: adGroups.length,
          keywords: keywords.length,
          ads: ads.length,
          conversions: conversions.length,
        });
      } catch (syncError) {
        // Update sync history with error
        if (syncRecord) {
          await supabase
            .from('google_ads_sync_history')
            .update({
              status: 'failed',
              error_message: syncError instanceof Error ? syncError.message : 'Unknown error',
              completed_at: new Date().toISOString(),
            })
            .eq('id', syncRecord.id);
        }
        throw syncError;
      }
    } catch (error) {
      console.error('❌ Backend: Error syncing data:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Get campaigns from cache
  static async getCampaigns(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId } = req.params;

      const { data: campaigns, error } = await supabase
        .from('google_ads_campaigns')
        .select('*')
        .eq('ad_account_id', adAccountId)
        .order('campaign_name');

      if (error) {
        throw error;
      }

      res.json({ campaigns: campaigns || [] });
    } catch (error) {
      console.error('❌ Backend: Error fetching campaigns:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Get ad groups from cache
  static async getAdGroups(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId } = req.params;
      const { campaignId } = req.query;

      let query = supabase
        .from('google_ads_ad_groups')
        .select('*')
        .eq('ad_account_id', adAccountId);

      if (campaignId) {
        query = query.eq('campaign_id', campaignId);
      }

      const { data: adGroups, error } = await query.order('ad_group_name');

      if (error) {
        throw error;
      }

      res.json({ adGroups: adGroups || [] });
    } catch (error) {
      console.error('❌ Backend: Error fetching ad groups:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Get keywords from cache
  static async getKeywords(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId } = req.params;
      const { adGroupId, campaignId } = req.query;

      let query = supabase
        .from('google_ads_keywords')
        .select('*')
        .eq('ad_account_id', adAccountId);

      if (adGroupId) {
        query = query.eq('ad_group_id', adGroupId);
      }

      if (campaignId) {
        query = query.eq('campaign_id', campaignId);
      }

      const { data: keywords, error } = await query.order('impressions', { ascending: false });

      if (error) {
        throw error;
      }

      res.json({ keywords: keywords || [] });
    } catch (error) {
      console.error('❌ Backend: Error fetching keywords:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Get ads from cache
  static async getAds(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId } = req.params;
      const { adGroupId, campaignId } = req.query;

      let query = supabase
        .from('google_ads_ads')
        .select('*')
        .eq('ad_account_id', adAccountId);

      if (adGroupId) {
        query = query.eq('ad_group_id', adGroupId);
      }

      if (campaignId) {
        query = query.eq('campaign_id', campaignId);
      }

      const { data: ads, error } = await query.order('impressions', { ascending: false });

      if (error) {
        throw error;
      }

      res.json({ ads: ads || [] });
    } catch (error) {
      console.error('❌ Backend: Error fetching ads:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Get conversions from cache
  static async getConversions(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId } = req.params;

      const { data: conversions, error } = await supabase
        .from('google_ads_conversions')
        .select('*')
        .eq('ad_account_id', adAccountId)
        .order('conversion_action_name');

      if (error) {
        throw error;
      }

      res.json({ conversions: conversions || [] });
    } catch (error) {
      console.error('❌ Backend: Error fetching conversions:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Get search terms report
  static async getSearchTermsReport(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId } = req.query;
      const { startDate, endDate } = req.query;

      if (!adAccountId) {
        res.status(400).json({ error: 'Ad account ID is required' });
        return;
      }

      // Get ad account
      const { data: adAccount, error: accountError } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('id', adAccountId)
        .single();

      if (accountError || !adAccount) {
        res.status(404).json({ error: 'Ad account not found' });
        return;
      }

      const accessToken = adAccount.access_token;
      const customerId = adAccount.account_id;

      const searchTerms = await GoogleAdsAPI.getSearchTerms(
        accessToken,
        customerId,
        startDate as string,
        endDate as string
      );

      res.json({ searchTerms });
    } catch (error) {
      console.error('❌ Backend: Error fetching search terms:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Helper methods to save data to cache

  private static async saveCampaigns(adAccountId: string, campaigns: unknown[]): Promise<void> {
    for (const result of campaigns) {
      const typedResult = result as Record<string, any>;
      const campaign = typedResult.campaign;
      const budget = typedResult.campaignBudget;
      const metrics = typedResult.metrics;

      await supabase
        .from('google_ads_campaigns')
        .upsert({
          ad_account_id: adAccountId,
          campaign_id: campaign.id.toString(),
          campaign_name: campaign.name,
          status: campaign.status,
          campaign_type: campaign.advertisingChannelType,
          budget_amount_micros: budget?.amountMicros || 0,
          budget_type: budget?.type || 'UNSPECIFIED',
          bidding_strategy_type: campaign.biddingStrategyType || 'UNSPECIFIED',
          start_date: campaign.startDate,
          end_date: campaign.endDate,
          target_cpa_micros: campaign.targetCpa?.targetCpaMicros,
          target_roas: campaign.targetRoas?.targetRoas,
          impressions: metrics?.impressions || 0,
          clicks: metrics?.clicks || 0,
          cost_micros: metrics?.costMicros || 0,
          conversions: metrics?.conversions || 0,
          conversions_value: metrics?.conversionsValue || 0,
          ctr: metrics?.ctr || 0,
          average_cpc_micros: metrics?.averageCpc || 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,campaign_id'
        });
    }
  }

  private static async saveAdGroups(adAccountId: string, adGroups: unknown[]): Promise<void> {
    for (const result of adGroups) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const typedResult = result as Record<string, any>;
      const adGroup = typedResult.adGroup;
      const campaign = typedResult.campaign;
      const metrics = typedResult.metrics;

      await supabase
        .from('google_ads_ad_groups')
        .upsert({
          ad_account_id: adAccountId,
          campaign_id: campaign.id.toString(),
          ad_group_id: adGroup.id.toString(),
          ad_group_name: adGroup.name,
          status: adGroup.status,
          type: adGroup.type,
          cpc_bid_micros: adGroup.cpcBidMicros,
          impressions: metrics?.impressions || 0,
          clicks: metrics?.clicks || 0,
          cost_micros: metrics?.costMicros || 0,
          conversions: metrics?.conversions || 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,ad_group_id'
        });
    }
  }

  private static async saveKeywords(adAccountId: string, keywords: unknown[]): Promise<void> {
    for (const result of keywords) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const typedResult = result as Record<string, any>;
      const criterion = typedResult.adGroupCriterion;
      const campaign = typedResult.campaign;
      const adGroup = typedResult.adGroup;
      const metrics = typedResult.metrics;

      if (!criterion || !criterion.keyword) continue;

      await supabase
        .from('google_ads_keywords')
        .upsert({
          ad_account_id: adAccountId,
          ad_group_id: adGroup.id.toString(),
          campaign_id: campaign.id.toString(),
          criterion_id: criterion.criterionId.toString(),
          keyword_text: criterion.keyword.text,
          match_type: criterion.keyword.matchType,
          status: criterion.status,
          cpc_bid_micros: criterion.cpcBidMicros,
          quality_score: criterion.qualityInfo?.qualityScore,
          impressions: metrics?.impressions || 0,
          clicks: metrics?.clicks || 0,
          cost_micros: metrics?.costMicros || 0,
          conversions: metrics?.conversions || 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,criterion_id'
        });
    }
  }

  private static async saveAds(adAccountId: string, ads: unknown[]): Promise<void> {
    for (const result of ads) {
      const typedResult = result as Record<string, any>;
      const adGroupAd = typedResult.adGroupAd;
      const ad = adGroupAd?.ad;
      const campaign = typedResult.campaign;
      const adGroup = typedResult.adGroup;
      const metrics = typedResult.metrics;

      if (!ad) continue;

      await supabase
        .from('google_ads_ads')
        .upsert({
          ad_account_id: adAccountId,
          ad_group_id: adGroup.id.toString(),
          campaign_id: campaign.id.toString(),
          ad_id: ad.id.toString(),
          ad_type: ad.type,
          status: adGroupAd.status,
          headlines: ad.responsiveSearchAd?.headlines || [],
          descriptions: ad.responsiveSearchAd?.descriptions || [],
          final_urls: ad.finalUrls || [],
          impressions: metrics?.impressions || 0,
          clicks: metrics?.clicks || 0,
          cost_micros: metrics?.costMicros || 0,
          conversions: metrics?.conversions || 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,ad_id'
        });
    }
  }

  private static async saveConversions(adAccountId: string, conversions: unknown[]): Promise<void> {
    for (const result of conversions) {
      const typedResult = result as Record<string, any>;
      const conversionAction = typedResult.conversionAction;

      if (!conversionAction) continue;

      await supabase
        .from('google_ads_conversions')
        .upsert({
          ad_account_id: adAccountId,
          conversion_action_id: conversionAction.id.toString(),
          conversion_action_name: conversionAction.name,
          conversion_type: conversionAction.type,
          category: conversionAction.category,
          status: conversionAction.status,
          default_value: conversionAction.valueSettings?.defaultValue,
          default_currency_code: conversionAction.valueSettings?.defaultCurrencyCode,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,conversion_action_id'
        });
    }
  }
}

import { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { supabase } from '../config/database.js';
import { GoogleAdsAPI } from '../services/googleAdsService.js';
import { LeadTransformer } from '../utils/leadUtils.js';
import { notifyNewLeadToOrganization } from '../services/notificationService.js';
import { GoogleAdsLead } from '../types/googleAds.js';


type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json }
  | Json[];

type DbTimestamp = string;

type GoogleAdsCampaignRow = {
  id: string;
  ad_account_id: string;
  campaign_id: string;
  campaign_name: string;
  status: string;
  campaign_type: string;
  budget_amount_micros: string | number | null;
  budget_type: string | null;
  bidding_strategy_type: string | null;
  start_date: string | null;
  end_date: string | null;
  target_cpa_micros: string | number | null;
  target_roas: string | number | null;
  impressions: string | number | null;
  clicks: string | number | null;
  cost_micros: string | number | null;
  conversions: string | number | null;
  conversions_value: string | number | null;
  ctr: string | number | null;
  average_cpc_micros: string | number | null;
  last_synced_at: DbTimestamp | null;
  created_at: DbTimestamp | null;
  updated_at: DbTimestamp | null;
};

type GoogleAdsAdGroupRow = {
  id: string;
  ad_account_id: string;
  campaign_id: string;
  ad_group_id: string;
  ad_group_name: string;
  status: string;
  type: string | null;
  cpc_bid_micros: string | number | null;
  impressions: string | number | null;
  clicks: string | number | null;
  cost_micros: string | number | null;
  conversions: string | number | null;
  last_synced_at: DbTimestamp | null;
  created_at: DbTimestamp | null;
  updated_at: DbTimestamp | null;
};

type GoogleAdsKeywordRow = {
  id: string;
  ad_account_id: string;
  ad_group_id: string;
  campaign_id: string;
  criterion_id: string;
  keyword_text: string;
  match_type: string;
  status: string;
  cpc_bid_micros: string | number | null;
  quality_score: number | null;
  impressions: string | number | null;
  clicks: string | number | null;
  cost_micros: string | number | null;
  conversions: string | number | null;
  last_synced_at: DbTimestamp | null;
  created_at: DbTimestamp | null;
  updated_at: DbTimestamp | null;
};

type GoogleAdsAdRow = {
  id: string;
  ad_account_id: string;
  ad_group_id: string;
  campaign_id: string;
  ad_id: string;
  ad_type: string;
  status: string;
  headlines: Json | null;
  descriptions: Json | null;
  final_urls: Json | null;
  impressions: string | number | null;
  clicks: string | number | null;
  cost_micros: string | number | null;
  conversions: string | number | null;
  last_synced_at: DbTimestamp | null;
  created_at: DbTimestamp | null;
  updated_at: DbTimestamp | null;
};

type GoogleAdsConversionRow = {
  id: string;
  ad_account_id: string;
  conversion_action_id: string;
  conversion_action_name: string;
  conversion_type: string;
  category: string | null;
  status: string;
  default_value: string | number | null;
  default_currency_code: string | null;
  last_synced_at: DbTimestamp | null;
  created_at: DbTimestamp | null;
  updated_at: DbTimestamp | null;
};

const toNumber = (value: unknown): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const toStringArray = (value: unknown): string[] => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((v) => (typeof v === 'string' ? v : typeof v === 'object' && v && 'text' in v ? String((v as { text?: unknown }).text ?? '') : String(v)))
      .filter((v) => v.length > 0);
  }
  return [];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getRecord = (value: unknown): Record<string, unknown> | null => (isRecord(value) ? value : null);

const getArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const mapCampaignRow = (row: GoogleAdsCampaignRow) => ({
  campaignId: row.campaign_id,
  campaignName: row.campaign_name,
  status: row.status,
  campaignType: row.campaign_type,
  budgetAmountMicros: toNumber(row.budget_amount_micros),
  budgetType: row.budget_type ?? 'UNSPECIFIED',
  biddingStrategyType: row.bidding_strategy_type ?? 'UNSPECIFIED',
  startDate: row.start_date ?? undefined,
  endDate: row.end_date ?? undefined,
  targetCpaMicros: row.target_cpa_micros ? toNumber(row.target_cpa_micros) : undefined,
  targetRoas: row.target_roas ? toNumber(row.target_roas) : undefined,
  impressions: toNumber(row.impressions),
  clicks: toNumber(row.clicks),
  costMicros: toNumber(row.cost_micros),
  conversions: toNumber(row.conversions),
  conversionsValue: toNumber(row.conversions_value),
  ctr: toNumber(row.ctr),
  averageCpcMicros: toNumber(row.average_cpc_micros),
  lastSyncedAt: row.last_synced_at ?? undefined,
  createdAt: row.created_at ?? undefined,
  updatedAt: row.updated_at ?? undefined,
});

const mapAdGroupRow = (row: GoogleAdsAdGroupRow) => ({
  adGroupId: row.ad_group_id,
  adGroupName: row.ad_group_name,
  campaignId: row.campaign_id,
  status: row.status,
  type: row.type ?? 'UNSPECIFIED',
  cpcBidMicros: toNumber(row.cpc_bid_micros),
  impressions: toNumber(row.impressions),
  clicks: toNumber(row.clicks),
  costMicros: toNumber(row.cost_micros),
  conversions: toNumber(row.conversions),
  lastSyncedAt: row.last_synced_at ?? undefined,
});

const mapKeywordRow = (row: GoogleAdsKeywordRow) => ({
  criterionId: row.criterion_id,
  keywordText: row.keyword_text,
  matchType: row.match_type,
  adGroupId: row.ad_group_id,
  campaignId: row.campaign_id,
  status: row.status,
  cpcBidMicros: toNumber(row.cpc_bid_micros),
  qualityScore: row.quality_score ?? undefined,
  impressions: toNumber(row.impressions),
  clicks: toNumber(row.clicks),
  costMicros: toNumber(row.cost_micros),
  conversions: toNumber(row.conversions),
  lastSyncedAt: row.last_synced_at ?? undefined,
});

const mapAdRow = (row: GoogleAdsAdRow) => ({
  adId: row.ad_id,
  adGroupId: row.ad_group_id,
  campaignId: row.campaign_id,
  adType: row.ad_type,
  status: row.status,
  // Stored as jsonb; we normalize to arrays
  headlines: Array.isArray(row.headlines) ? (row.headlines as Json[]) : [],
  descriptions: Array.isArray(row.descriptions) ? (row.descriptions as Json[]) : [],
  finalUrls: toStringArray(row.final_urls),
  impressions: toNumber(row.impressions),
  clicks: toNumber(row.clicks),
  costMicros: toNumber(row.cost_micros),
  conversions: toNumber(row.conversions),
  lastSyncedAt: row.last_synced_at ?? undefined,
});

const mapConversionRow = (row: GoogleAdsConversionRow) => ({
  conversionActionId: row.conversion_action_id,
  conversionActionName: row.conversion_action_name,
  conversionType: row.conversion_type,
  category: row.category ?? undefined,
  status: row.status,
  defaultValue: row.default_value ? toNumber(row.default_value) : undefined,
  defaultCurrencyCode: row.default_currency_code ?? undefined,
  lastSyncedAt: row.last_synced_at ?? undefined,
});

export class GoogleAdsManagementController {
  /**
   * Active Google Ads account for the authenticated user (from X-User-Id).
   * Does not expose other users' accounts.
   */
  static async getMyGoogleAdsAccount(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const userId = typed.userId?.trim();
      if (!userId) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const { data: userRow, error: userErr } = await supabase
        .from('users')
        .select('id, role')
        .eq('id', userId)
        .maybeSingle();

      if (userErr || !userRow) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const headerRole = typed.userRole;
      if (headerRole && headerRole !== userRow.role) {
        res.status(403).json({ error: 'Session role does not match user record' });
        return;
      }

      const { data, error } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('user_id', userId)
        .eq('platform', 'google_ads')
        .eq('is_active', true)
        .maybeSingle();

      if (error) {
        console.error('getMyGoogleAdsAccount:', error);
        res.status(500).json({ error: error.message });
        return;
      }

      if (!data) {
        res.json({ account: null });
        return;
      }

      const platformData =
        data.platform_data && typeof data.platform_data === 'object' && !Array.isArray(data.platform_data)
          ? (data.platform_data as Record<string, unknown>)
          : {};

      res.json({
        account: {
          id: data.id as string,
          customerId: data.account_id as string,
          descriptiveName: (data.account_name as string) || '',
          currencyCode: typeof platformData.currency === 'string' ? platformData.currency : 'USD',
          timeZone: typeof platformData.timezone === 'string' ? platformData.timezone : 'America/New_York',
          lastSyncAt: data.last_sync_at ? String(data.last_sync_at) : undefined,
        },
      });
    } catch (err) {
      console.error('getMyGoogleAdsAccount:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unknown error' });
    }
  }

  // Sync all data for an ad account
  static async syncAllData(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId } = req.body;

      if (!adAccountId) {
        res.status(400).json({ error: 'Ad account ID is required' });
        return;
      }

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
        let accessToken = adAccount.access_token;
        const refreshToken = adAccount.refresh_token;

        if (refreshToken) {
          const now = new Date();
          const expiresAt = adAccount.token_expires_at ? new Date(adAccount.token_expires_at) : null;
          
          // Refresh if expired or expires in less than 5 minutes, or if no expiry date is set
          if (!expiresAt || now.getTime() + 5 * 60 * 1000 >= expiresAt.getTime()) {
            try {
              const tokenData = await GoogleAdsAPI.refreshAccessToken(refreshToken);
              accessToken = tokenData.access_token;
              
              // Update DB with new token
              const { error: updateError } = await supabase
                .from('ad_accounts')
                .update({
                  access_token: accessToken,
                  token_expires_at: new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
                })
                .eq('id', adAccountId);

              if (updateError) {
                console.error('❌ Backend: Failed to update token in database:', updateError);
              } else {
              }
            } catch (refreshError) {
              console.error('❌ Backend: Failed to refresh token:', refreshError);
              // If refresh fails, we'll try with the existing token, but it will likely fail
              // Log error to sync history
              if (syncRecord) {
                await supabase
                  .from('google_ads_sync_history')
                  .update({
                    error_message: `Token refresh failed: ${refreshError instanceof Error ? refreshError.message : 'Unknown error'}`
                  })
                  .eq('id', syncRecord.id);
              }
            }
          }
        } else {
          console.warn('⚠️ Backend: No refresh token found for account. Token refresh skipped.');
        }

        const customerId = adAccount.account_id;

        // Sync campaigns
        const campaigns = await GoogleAdsAPI.getCampaignsWithMetrics(accessToken, customerId);
        await GoogleAdsManagementController.saveCampaigns(adAccountId, campaigns);

        // Sync ad groups
        const adGroups = await GoogleAdsAPI.getAdGroups(accessToken, customerId);
        await GoogleAdsManagementController.saveAdGroups(adAccountId, adGroups);

        // Sync keywords
        const keywords = await GoogleAdsAPI.getKeywordsWithMetrics(accessToken, customerId);
        await GoogleAdsManagementController.saveKeywords(adAccountId, keywords);

        // Sync ads
        const ads = await GoogleAdsAPI.getAds(accessToken, customerId);
        await GoogleAdsManagementController.saveAds(adAccountId, ads);

        // Sync conversions
        const conversions = await GoogleAdsAPI.getConversionActionsWithMetrics(accessToken, customerId);
        await GoogleAdsManagementController.saveConversions(adAccountId, conversions);

        // Sync leads
        console.log('🔄 Backend: Syncing leads for account:', adAccountId);
        const leads = await GoogleAdsAPI.getLeads(accessToken, customerId);
        const leadsSynced = await GoogleAdsManagementController.saveLeads(adAccount.user_id, leads);

        const totalRecords = campaigns.length + adGroups.length + keywords.length + ads.length + conversions.length + leadsSynced;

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

      const rows = (campaigns ?? []) as GoogleAdsCampaignRow[];
      res.json({ campaigns: rows.map(mapCampaignRow) });
    } catch (error) {
      console.error('❌ Backend: Error fetching campaigns:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async getCampaignById(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId, campaignId } = req.params;

      const { data: campaign, error } = await supabase
        .from('google_ads_campaigns')
        .select('*')
        .eq('ad_account_id', adAccountId)
        .eq('campaign_id', campaignId)
        .single();

      if (error || !campaign) {
        res.status(404).json({ error: 'Campaign not found' });
        return;
      }

      res.json({ campaign: mapCampaignRow(campaign as GoogleAdsCampaignRow) });
    } catch (error) {
      console.error('❌ Backend: Error fetching campaign:', error);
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

      const rows = (adGroups ?? []) as GoogleAdsAdGroupRow[];
      res.json({ adGroups: rows.map(mapAdGroupRow) });
    } catch (error) {
      console.error('❌ Backend: Error fetching ad groups:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async getAdGroupById(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId, adGroupId } = req.params;

      const { data: adGroup, error } = await supabase
        .from('google_ads_ad_groups')
        .select('*')
        .eq('ad_account_id', adAccountId)
        .eq('ad_group_id', adGroupId)
        .single();

      if (error || !adGroup) {
        res.status(404).json({ error: 'Ad group not found' });
        return;
      }

      res.json({ adGroup: mapAdGroupRow(adGroup as GoogleAdsAdGroupRow) });
    } catch (error) {
      console.error('❌ Backend: Error fetching ad group:', error);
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

      const rows = (keywords ?? []) as GoogleAdsKeywordRow[];
      res.json({ keywords: rows.map(mapKeywordRow) });
    } catch (error) {
      console.error('❌ Backend: Error fetching keywords:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async getKeywordById(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId, criterionId } = req.params;

      const { data: keyword, error } = await supabase
        .from('google_ads_keywords')
        .select('*')
        .eq('ad_account_id', adAccountId)
        .eq('criterion_id', criterionId)
        .single();

      if (error || !keyword) {
        res.status(404).json({ error: 'Keyword not found' });
        return;
      }

      res.json({ keyword: mapKeywordRow(keyword as GoogleAdsKeywordRow) });
    } catch (error) {
      console.error('❌ Backend: Error fetching keyword:', error);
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

      const rows = (ads ?? []) as GoogleAdsAdRow[];
      res.json({ ads: rows.map(mapAdRow) });
    } catch (error) {
      console.error('❌ Backend: Error fetching ads:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async getAdById(req: Request, res: Response): Promise<void> {
    try {
      const { adAccountId, adId } = req.params;

      const { data: ad, error } = await supabase
        .from('google_ads_ads')
        .select('*')
        .eq('ad_account_id', adAccountId)
        .eq('ad_id', adId)
        .single();

      if (error || !ad) {
        res.status(404).json({ error: 'Ad not found' });
        return;
      }

      res.json({ ad: mapAdRow(ad as GoogleAdsAdRow) });
    } catch (error) {
      console.error('❌ Backend: Error fetching ad:', error);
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

      const rows = (conversions ?? []) as GoogleAdsConversionRow[];
      res.json({ conversions: rows.map(mapConversionRow) });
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
      const typedResult = getRecord(result);
      if (!typedResult) continue;

      const campaign = getRecord(typedResult.campaign);
      if (!campaign) continue;

      const budget = getRecord(typedResult.campaignBudget);
      const metrics = getRecord(typedResult.metrics);
      const targetCpa = getRecord(campaign.targetCpa);
      const targetRoas = getRecord(campaign.targetRoas);

      await supabase
        .from('google_ads_campaigns')
        .upsert({
          ad_account_id: adAccountId,
          campaign_id: String(campaign.id ?? ''),
          campaign_name: String(campaign.name ?? ''),
          status: String(campaign.status ?? ''),
          campaign_type: String(campaign.advertisingChannelType ?? ''),
          budget_amount_micros: budget?.amountMicros ?? 0,
          budget_type: String(budget?.type ?? 'UNSPECIFIED'),
          bidding_strategy_type: String(campaign.biddingStrategyType ?? 'UNSPECIFIED'),
          start_date: campaign.startDate ? String(campaign.startDate) : null,
          end_date: campaign.endDate ? String(campaign.endDate) : null,
          target_cpa_micros: targetCpa?.targetCpaMicros ?? null,
          target_roas: targetRoas?.targetRoas ?? null,
          impressions: metrics?.impressions ?? 0,
          clicks: metrics?.clicks ?? 0,
          cost_micros: metrics?.costMicros ?? 0,
          conversions: metrics?.conversions ?? 0,
          conversions_value: metrics?.conversionsValue ?? 0,
          ctr: metrics?.ctr ?? 0,
          average_cpc_micros: metrics?.averageCpc ?? 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,campaign_id'
        });
    }
  }

  private static async saveAdGroups(adAccountId: string, adGroups: unknown[]): Promise<void> {
    for (const result of adGroups) {
      const typedResult = getRecord(result);
      if (!typedResult) continue;

      const adGroup = getRecord(typedResult.adGroup);
      const campaign = getRecord(typedResult.campaign);
      const metrics = getRecord(typedResult.metrics);
      if (!adGroup || !campaign) continue;

      await supabase
        .from('google_ads_ad_groups')
        .upsert({
          ad_account_id: adAccountId,
          campaign_id: String(campaign.id ?? ''),
          ad_group_id: String(adGroup.id ?? ''),
          ad_group_name: String(adGroup.name ?? ''),
          status: String(adGroup.status ?? ''),
          type: adGroup.type ? String(adGroup.type) : null,
          cpc_bid_micros: adGroup.cpcBidMicros ?? 0,
          impressions: metrics?.impressions ?? 0,
          clicks: metrics?.clicks ?? 0,
          cost_micros: metrics?.costMicros ?? 0,
          conversions: metrics?.conversions ?? 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,ad_group_id'
        });
    }
  }

  private static async saveKeywords(adAccountId: string, keywords: unknown[]): Promise<void> {
    for (const result of keywords) {
      const typedResult = getRecord(result);
      if (!typedResult) continue;

      const criterion = getRecord(typedResult.adGroupCriterion);
      const campaign = getRecord(typedResult.campaign);
      const adGroup = getRecord(typedResult.adGroup);
      const metrics = getRecord(typedResult.metrics);
      if (!criterion || !campaign || !adGroup) continue;

      const keyword = getRecord(criterion.keyword);
      const qualityInfo = getRecord(criterion.qualityInfo);
      if (!keyword) continue;

      await supabase
        .from('google_ads_keywords')
        .upsert({
          ad_account_id: adAccountId,
          ad_group_id: String(adGroup.id ?? ''),
          campaign_id: String(campaign.id ?? ''),
          criterion_id: String(criterion.criterionId ?? ''),
          keyword_text: String(keyword.text ?? ''),
          match_type: String(keyword.matchType ?? ''),
          status: String(criterion.status ?? ''),
          cpc_bid_micros: criterion.cpcBidMicros ?? 0,
          quality_score: qualityInfo?.qualityScore ?? null,
          impressions: metrics?.impressions ?? 0,
          clicks: metrics?.clicks ?? 0,
          cost_micros: metrics?.costMicros ?? 0,
          conversions: metrics?.conversions ?? 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,criterion_id'
        });
    }
  }

  private static async saveAds(adAccountId: string, ads: unknown[]): Promise<void> {
    for (const result of ads) {
      const typedResult = getRecord(result);
      if (!typedResult) continue;

      const adGroupAd = getRecord(typedResult.adGroupAd);
      const campaign = getRecord(typedResult.campaign);
      const adGroup = getRecord(typedResult.adGroup);
      const metrics = getRecord(typedResult.metrics);

      const ad = adGroupAd ? getRecord(adGroupAd.ad) : null;
      if (!ad || !campaign || !adGroup) continue;

      const responsiveSearchAd = getRecord(ad.responsiveSearchAd);
      const headlines = responsiveSearchAd ? getArray(responsiveSearchAd.headlines) : [];
      const descriptions = responsiveSearchAd ? getArray(responsiveSearchAd.descriptions) : [];
      const finalUrls = getArray(ad.finalUrls);

      await supabase
        .from('google_ads_ads')
        .upsert({
          ad_account_id: adAccountId,
          ad_group_id: String(adGroup.id ?? ''),
          campaign_id: String(campaign.id ?? ''),
          ad_id: String(ad.id ?? ''),
          ad_type: String(ad.type ?? ''),
          status: String(adGroupAd?.status ?? ''),
          headlines,
          descriptions,
          final_urls: finalUrls,
          impressions: metrics?.impressions ?? 0,
          clicks: metrics?.clicks ?? 0,
          cost_micros: metrics?.costMicros ?? 0,
          conversions: metrics?.conversions ?? 0,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,ad_id'
        });
    }
  }

  private static async saveConversions(adAccountId: string, conversions: unknown[]): Promise<void> {
    for (const result of conversions) {
      const typedResult = getRecord(result);
      if (!typedResult) continue;

      const conversionAction = getRecord(typedResult.conversionAction);
      if (!conversionAction) continue;

      const valueSettings = getRecord(conversionAction.valueSettings);

      await supabase
        .from('google_ads_conversions')
        .upsert({
          ad_account_id: adAccountId,
          conversion_action_id: String(conversionAction.id ?? ''),
          conversion_action_name: String(conversionAction.name ?? ''),
          conversion_type: String(conversionAction.type ?? ''),
          category: conversionAction.category ? String(conversionAction.category) : null,
          status: String(conversionAction.status ?? ''),
          default_value: valueSettings?.defaultValue ?? null,
          default_currency_code: valueSettings?.defaultCurrencyCode ? String(valueSettings.defaultCurrencyCode) : null,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'ad_account_id,conversion_action_id'
        });
    }
  }

  // Save leads to database
  static async saveLeads(userId: string, leads: GoogleAdsLead[]): Promise<number> {
    if (!leads || leads.length === 0) return 0;

    let syncedCount = 0;

    // Get organization ID for the user
    const { data: userData } = await supabase
      .from('users')
      .select('organization_id, id, role')
      .eq('id', userId)
      .single();

    const organizationId = userData?.role === 'organization' ? userData.id : userData?.organization_id;

    if (!organizationId) {
      console.error('❌ Backend: Could not find organization ID for user:', userId);
      return 0;
    }

    for (const leadData of leads) {
      try {
        // Transform Google Ads lead to CRM lead
        const transformedLead = LeadTransformer.transformGoogleAdsLead(leadData);
        transformedLead.organization_id = organizationId;

        // Check if lead already exists based on ad_lead_id
        if (transformedLead.ad_lead_id) {
          const { data: existingLead } = await supabase
            .from('leads')
            .select('id')
            .eq('ad_lead_id', transformedLead.ad_lead_id)
            .eq('organization_id', organizationId)
            .maybeSingle();

          if (!existingLead) {
            // Insert new lead
            const { data: newLead, error: insertError } = await supabase
              .from('leads')
              .insert(transformedLead)
              .select()
              .single();

            if (insertError) {
              console.error('❌ Backend: Error inserting lead:', insertError);
              continue;
            }

            syncedCount++;

            // Notify organization stakeholders
            await notifyNewLeadToOrganization({
              leadId: newLead.id,
              leadName: newLead.full_name || `${newLead.first_name} ${newLead.last_name}`,
              leadSource: newLead.lead_source || 'Google Ads',
              organizationId: organizationId,
              leadEmail: newLead.email,
              leadPhone: newLead.phone
            });
          }
        }
      } catch (error) {
        console.error('❌ Backend: Error processing lead during sync:', error);
      }
    }

    return syncedCount;
  }
}

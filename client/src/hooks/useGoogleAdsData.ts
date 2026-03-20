import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../../supabase/lib/supabase';
import { GoogleAdsManagementService } from '../services/GoogleAdsManagementService';
import type {
  GoogleAdsCampaign,
  GoogleAdsAdGroup,
  GoogleAdsKeyword,
  GoogleAdsAd,
  GoogleAdsConversionAction,
  GoogleAdsAccount,
  GoogleAdsSearchTerm,
  GoogleAdsBiddingStrategy,
} from '../types/google-ads';

interface UseGoogleAdsAccountResult {
  account: GoogleAdsAccount | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useGoogleAdsAccount(userId: string): UseGoogleAdsAccountResult {
  const [account, setAccount] = useState<GoogleAdsAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAccount = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('user_id', userId)
        .eq('platform', 'google_ads')
        .eq('is_active', true)
        .single();

      if (fetchError) throw fetchError;

      if (data) {
        setAccount({
          id: data.id,
          customerId: data.account_id,
          descriptiveName: data.account_name,
          currencyCode: data.platform_data?.currency || 'USD',
          timeZone: data.platform_data?.timezone || 'America/New_York',
          lastSyncAt: data.last_sync_at,
        });
      }
    } catch (err) {
      console.error('Error fetching Google Ads account:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch account');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchAccount();
  }, [fetchAccount]);

  return { account, loading, error, refresh: fetchAccount };
}

interface UseGoogleAdsCampaignsResult {
  campaigns: GoogleAdsCampaign[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  lastSynced: Date | null;
}

export function useGoogleAdsCampaigns(adAccountId: string): UseGoogleAdsCampaignsResult {
  const [campaigns, setCampaigns] = useState<GoogleAdsCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);

  const fetchCampaigns = useCallback(async () => {
    if (!adAccountId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await GoogleAdsManagementService.getCampaigns(adAccountId);
      setCampaigns(data);

      // Get last sync time from first campaign
      if (data.length > 0 && data[0].lastSyncedAt) {
        setLastSynced(new Date(data[0].lastSyncedAt));
      }
    } catch (err) {
      console.error('Error fetching campaigns:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch campaigns');
    } finally {
      setLoading(false);
    }
  }, [adAccountId]);

  useEffect(() => {
    fetchCampaigns();
  }, [fetchCampaigns]);

  return { campaigns, loading, error, refresh: fetchCampaigns, lastSynced };
}

interface UseGoogleAdsAdGroupsResult {
  adGroups: GoogleAdsAdGroup[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useGoogleAdsAdGroups(
  adAccountId: string,
  campaignId?: string
): UseGoogleAdsAdGroupsResult {
  const [adGroups, setAdGroups] = useState<GoogleAdsAdGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAdGroups = useCallback(async () => {
    if (!adAccountId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await GoogleAdsManagementService.getAdGroups(adAccountId, campaignId);
      setAdGroups(data);
    } catch (err) {
      console.error('Error fetching ad groups:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch ad groups');
    } finally {
      setLoading(false);
    }
  }, [adAccountId, campaignId]);

  useEffect(() => {
    fetchAdGroups();
  }, [fetchAdGroups]);

  return { adGroups, loading, error, refresh: fetchAdGroups };
}

interface UseGoogleAdsKeywordsResult {
  keywords: GoogleAdsKeyword[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useGoogleAdsKeywords(
  adAccountId: string,
  adGroupId?: string,
  campaignId?: string
): UseGoogleAdsKeywordsResult {
  const [keywords, setKeywords] = useState<GoogleAdsKeyword[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchKeywords = useCallback(async () => {
    if (!adAccountId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await GoogleAdsManagementService.getKeywords(
        adAccountId,
        adGroupId,
        campaignId
      );
      setKeywords(data);
    } catch (err) {
      console.error('Error fetching keywords:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch keywords');
    } finally {
      setLoading(false);
    }
  }, [adAccountId, adGroupId, campaignId]);

  useEffect(() => {
    fetchKeywords();
  }, [fetchKeywords]);

  return { keywords, loading, error, refresh: fetchKeywords };
}

interface UseGoogleAdsAdsResult {
  ads: GoogleAdsAd[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useGoogleAdsAds(
  adAccountId: string,
  adGroupId?: string,
  campaignId?: string
): UseGoogleAdsAdsResult {
  const [ads, setAds] = useState<GoogleAdsAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAds = useCallback(async () => {
    if (!adAccountId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await GoogleAdsManagementService.getAds(adAccountId, adGroupId, campaignId);
      setAds(data);
    } catch (err) {
      console.error('Error fetching ads:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch ads');
    } finally {
      setLoading(false);
    }
  }, [adAccountId, adGroupId, campaignId]);

  useEffect(() => {
    fetchAds();
  }, [fetchAds]);

  return { ads, loading, error, refresh: fetchAds };
}

interface UseGoogleAdsConversionsResult {
  conversions: GoogleAdsConversionAction[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useGoogleAdsConversions(adAccountId: string): UseGoogleAdsConversionsResult {
  const [conversions, setConversions] = useState<GoogleAdsConversionAction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchConversions = useCallback(async () => {
    if (!adAccountId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await GoogleAdsManagementService.getConversions(adAccountId);
      setConversions(data);
    } catch (err) {
      console.error('Error fetching conversions:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch conversions');
    } finally {
      setLoading(false);
    }
  }, [adAccountId]);

  useEffect(() => {
    fetchConversions();
  }, [fetchConversions]);

  return { conversions, loading, error, refresh: fetchConversions };
}

interface UseGoogleAdsSearchTermsResult {
  searchTerms: GoogleAdsSearchTerm[];
  loading: boolean;
  error: string | null;
  refresh: (startDate?: string, endDate?: string) => Promise<void>;
}

export function useGoogleAdsSearchTerms(
  adAccountId: string,
  startDate?: string,
  endDate?: string
): UseGoogleAdsSearchTermsResult {
  const [searchTerms, setSearchTerms] = useState<GoogleAdsSearchTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSearchTerms = useCallback(async (start?: string, end?: string) => {
    if (!adAccountId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Default to last 30 days
      const defaultEnd = new Date().toISOString().split('T')[0];
      const defaultStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      
      const data = await GoogleAdsManagementService.getSearchTermsReport(
        adAccountId,
        start || startDate || defaultStart,
        end || endDate || defaultEnd
      );
      setSearchTerms(data);
    } catch (err) {
      console.error('Error fetching search terms:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch search terms');
    } finally {
      setLoading(false);
    }
  }, [adAccountId, startDate, endDate]);

  useEffect(() => {
    fetchSearchTerms();
  }, [fetchSearchTerms]);

  return { searchTerms, loading, error, refresh: fetchSearchTerms };
}

interface UseGoogleAdsBiddingStrategiesResult {
  biddingStrategies: GoogleAdsBiddingStrategy[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useGoogleAdsBiddingStrategies(adAccountId: string): UseGoogleAdsBiddingStrategiesResult {
  const [biddingStrategies, setBiddingStrategies] = useState<GoogleAdsBiddingStrategy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBiddingStrategies = useCallback(async () => {
    if (!adAccountId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Fetch campaigns and aggregate by bidding strategy type
      const campaigns = await GoogleAdsManagementService.getCampaigns(adAccountId);
      
      // Group campaigns by bidding strategy type
      const strategyMap = new Map<string, GoogleAdsBiddingStrategy>();
      
      for (const campaign of campaigns) {
        const strategyType = campaign.biddingStrategyType || 'UNSPECIFIED';
        
        if (!strategyMap.has(strategyType)) {
          strategyMap.set(strategyType, {
            biddingStrategyType: strategyType,
            campaignCount: 0,
            totalBudgetMicros: 0,
            totalImpressions: 0,
            totalClicks: 0,
            totalCostMicros: 0,
            totalConversions: 0,
            avgCtr: 0,
            avgCpc: 0,
            campaigns: [],
          });
        }
        
        const strategy = strategyMap.get(strategyType)!;
        strategy.campaignCount += 1;
        strategy.totalBudgetMicros += campaign.budgetAmountMicros || 0;
        strategy.totalImpressions += campaign.impressions || 0;
        strategy.totalClicks += campaign.clicks || 0;
        strategy.totalCostMicros += campaign.costMicros || 0;
        strategy.totalConversions += campaign.conversions || 0;
        strategy.campaigns.push({
          campaignId: campaign.campaignId,
          campaignName: campaign.campaignName,
          status: campaign.status,
          budgetAmountMicros: campaign.budgetAmountMicros,
        });
      }
      
      // Calculate averages
      const strategies = Array.from(strategyMap.values()).map(strategy => ({
        ...strategy,
        avgCtr: strategy.totalImpressions > 0 ? strategy.totalClicks / strategy.totalImpressions : 0,
        avgCpc: strategy.totalClicks > 0 ? strategy.totalCostMicros / strategy.totalClicks : 0,
      }));
      
      // Sort by campaign count descending
      strategies.sort((a, b) => b.campaignCount - a.campaignCount);
      
      setBiddingStrategies(strategies);
    } catch (err) {
      console.error('Error fetching bidding strategies:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch bidding strategies');
    } finally {
      setLoading(false);
    }
  }, [adAccountId]);

  useEffect(() => {
    fetchBiddingStrategies();
  }, [fetchBiddingStrategies]);

  return { biddingStrategies, loading, error, refresh: fetchBiddingStrategies };
}

interface UseGoogleAdsSyncResult {
  syncing: boolean;
  progress: number;
  error: string | null;
  syncAll: () => Promise<void>;
}

export function useGoogleAdsSync(adAccountId: string): UseGoogleAdsSyncResult {
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const syncAll = useCallback(async () => {
    if (!adAccountId) return;

    setSyncing(true);
    setProgress(0);
    setError(null);

    try {
      // Simulate progress updates
      const progressInterval = setInterval(() => {
        setProgress((prev) => Math.min(prev + 10, 90));
      }, 500);

      await GoogleAdsManagementService.syncAllData(adAccountId);

      clearInterval(progressInterval);
      setProgress(100);

      // Reset after a short delay
      setTimeout(() => {
        setProgress(0);
        setSyncing(false);
      }, 1000);
    } catch (err) {
      console.error('Error syncing data:', err);
      setError(err instanceof Error ? err.message : 'Failed to sync data');
      setProgress(0);
      setSyncing(false);
    }
  }, [adAccountId]);

  return { syncing, progress, error, syncAll };
}

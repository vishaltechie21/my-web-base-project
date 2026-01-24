import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../supabase/lib/supabase';
import { GoogleAdsManagementService } from '../services/GoogleAdsManagementService';
import type {
  GoogleAdsCampaign,
  GoogleAdsAdGroup,
  GoogleAdsKeyword,
  GoogleAdsAd,
  GoogleAdsConversionAction,
  GoogleAdsAccount,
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

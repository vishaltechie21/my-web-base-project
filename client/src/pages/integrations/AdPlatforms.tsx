import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { supabase } from '../../../../supabase/lib/supabase';
import { googleAdsAPI } from '../../lib/google-ads-api';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
// import { linkedinAdsAPI } from '../../lib/linkedin-ads-api';
// import { xAdsAPI } from '../../lib/x-ads-api';
import Swal from 'sweetalert2';
import RuleSelectionModal from '../../components/integrations/RuleSelectionModal';
import PlatformConfigModal from '../../components/integrations/PlatformConfigModal';
import { API_BASE_URL } from '../../api';

interface MetaWebhookConfigRow {
  id: string;
  page_id: string;
  page_token: string;
  updated_at: string;
  created_at: string;
}

interface AdAccount {
  id: string;
  user_id: string;
  platform: string;
  account_id: string;
  account_name: string;
  is_active: boolean;
  last_sync_at: string | null;
  created_at: string;
  source_table?: 'ad_accounts' | 'meta_webhook_config';
  access_token?: string;
}

interface HousingConfig {
  id: string;
  organization_id: string;
  platform_name: string;
  platform_url: string;
  encryption_key: string;
  profile_id: string;
  rule_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export default function AdPlatforms() {
  const { data: user, loading: profileLoading } = useProfile();
  const navigate = useNavigate();
  const [adAccounts, setAdAccounts] = useState<AdAccount[]>([]);
  const [housingConfigs, setHousingConfigs] = useState<HousingConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);
  const [linkingPlatform, setLinkingPlatform] = useState<string | null>(null);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<{
    name: string;
    icon: string;
    handler: (ruleId?: string) => Promise<void> | void;
  } | null>(null);
  const [showHousingModal, setShowHousingModal] = useState(false);
  const [show99acresModal, setShow99acresModal] = useState(false);
  const [showNoBrokerModal, setShowNoBrokerModal] = useState(false);
  const [showMagicBricksModal, setShowMagicBricksModal] = useState(false);
  const [editingHousingConfig, setEditingHousingConfig] = useState<HousingConfig | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<{
    accountName: string;
    data: unknown;
    timestamp: Date;
  } | null>(null);
  const [showSyncJson, setShowSyncJson] = useState(false);

  // Load ad accounts and housing configs
  const loadAdAccounts = useCallback(async () => {
    try {
      // 1. Fetch standard ad accounts
      const { data: adAccountsData, error: adError } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (adError) throw adError;

      const combinedAccounts: AdAccount[] = (adAccountsData || []).map(acc => ({
        ...acc,
        source_table: 'ad_accounts' as const
      }));

      // 2. Fetch Meta Webhook Configs (Organization level)
      const organizationId = user?.role === 'organization' ? user.id : user?.organization_id;
      if (organizationId) {
        const { data: metaData, error: metaError } = await supabase
          .from('meta_webhook_config')
          .select('*')
          .eq('organization_id', organizationId);

        if (!metaError && metaData) {
          const metaAccounts = (metaData as MetaWebhookConfigRow[]).map((config) => ({
            id: config.id,
            user_id: user?.id || '',
            platform: 'meta_ads',
            account_id: config.page_id,
            account_name: `Page ID: ${config.page_id}`,
            is_active: true,
            last_sync_at: config.updated_at,
            created_at: config.created_at,
            source_table: 'meta_webhook_config' as const,
            access_token: config.page_token
          }));

          // Merge meta accounts
          metaAccounts.forEach(metaAcc => {
            // Avoid duplicates if for some reason it exists in both (unlikely but safe)
            if (!combinedAccounts.find(existing => existing.platform === 'meta_ads' && existing.account_id === metaAcc.account_id)) {
              combinedAccounts.push(metaAcc);
            }
          });
        }
      }

      setAdAccounts(combinedAccounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ad accounts');
    }
  }, [user?.id, user?.role, user?.organization_id]);

  const loadHousingConfigs = useCallback(async () => {
    try {
      const organizationId = user?.role === 'organization' ? user.id : user?.organization_id;
      if (!organizationId) return;

      const { data, error } = await supabase
        .from('housing_configs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setHousingConfigs(data || []);
    } catch (err) {
      console.error('Failed to load housing configs:', err);
    }
  }, [user?.role, user?.id, user?.organization_id]);

  const loadData = useCallback(async () => {
    setLoading(true);
    await Promise.all([
      loadAdAccounts(),
      loadHousingConfigs()
    ]);
    setLoading(false);
  }, [loadAdAccounts, loadHousingConfigs]);

  useEffect(() => {
    if (user?.id) {
      loadData();
    }
  }, [user?.id, loadData]);

  const handleDeleteAccount = async (account: AdAccount) => {
    const result = await Swal.fire({
      title: 'Delete Account?',
      text: `Are you sure you want to delete ${account.account_name}? This action cannot be undone and will stop syncing leads from this account.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, delete it',
      cancelButtonText: 'Cancel',
    });

    if (result.isConfirmed) {
      try {
        let error;

        if (account.source_table === 'meta_webhook_config') {
          const { error: delError } = await supabase
            .from('meta_webhook_config')
            .delete()
            .eq('id', account.id);
          error = delError;
        } else {
          const { error: delError } = await supabase
            .from('ad_accounts')
            .delete()
            .eq('id', account.id);
          error = delError;
        }

        if (error) throw error;

        await Swal.fire({
          title: 'Deleted!',
          text: `${account.account_name} has been deleted.`,
          icon: 'success',
          confirmButtonColor: '#2d65bc',
        });

        loadData();
      } catch (err) {
        console.error('Error deleting account:', err);
        await Swal.fire({
          title: 'Error',
          text: err instanceof Error ? err.message : 'Failed to delete account',
          icon: 'error',
          confirmButtonColor: '#2d65bc',
        });
      }
    }
  };

  const handleSyncAccount = async (account: AdAccount) => {
    try {
      // Show loading
      Swal.fire({
        title: 'Syncing...',
        text: `Fetching data from ${account.platform === 'google_ads' ? 'Google Ads' : 'Meta Ads'} account`,
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      let result;

      if (account.platform === 'google_ads') {
        // Use Management Service for Google Ads (Full Data Sync)
        result = await GoogleAdsManagementService.syncAllData(account.id);
      } else if (account.source_table === 'meta_webhook_config') {
        // Sync logic for Meta Webhook Config
        const { data: configData, error: fetchError } = await supabase
          .from('meta_webhook_config')
          .select('page_token, page_id')
          .eq('id', account.id)
          .single();

        if (fetchError || !configData?.page_token) {
          throw new Error('Page access token not found. Please reconnect the account.');
        }

        const endpoint = `${API_BASE_URL}/api/facebook-leadads/fetch-leads`;

        // Ensure user ID is available
        if (!user?.id) throw new Error('User ID not found');

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            accessToken: configData.page_token,
            accountId: configData.page_id, // Use page_id as account_id for Meta
            userId: user.id
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to sync account');
        }

        result = await response.json();

        // Update last sync time manually
        await supabase
          .from('meta_webhook_config')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', account.id);

      } else {
        // Existing Lead Sync logic for Meta (Legacy ad_accounts)
        // Get access token from database
        const { data: accountData, error: fetchError } = await supabase
          .from('ad_accounts')
          .select('access_token, refresh_token')
          .eq('id', account.id)
          .single();

        if (fetchError || !accountData?.access_token) {
          throw new Error('Access token not found. Please reconnect the account.');
        }

        const endpoint = `${API_BASE_URL}/api/facebook-leadads/fetch-leads`;

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            accessToken: accountData.access_token,
            accountId: account.account_id,
            userId: user?.id
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to sync account');
        }

        result = await response.json();

        // Update last sync time manually for leads sync
        await supabase
          .from('ad_accounts')
          .update({ last_sync_at: new Date().toISOString() })
          .eq('id', account.id);
      }

      setLastSyncResult({
        accountName: account.account_name,
        data: result,
        timestamp: new Date()
      });
      setShowSyncJson(true);

      const count = account.platform === 'google_ads'
        ? (result as Record<string, unknown>).recordsSynced
        : (result as Record<string, unknown>).count;

      await Swal.fire({
        title: 'Sync Complete!',
        text: `Successfully synced ${count || 0} records from ${account.account_name}`,
        icon: 'success',
        confirmButtonColor: '#2d65bc',
      });

      loadData();
    } catch (err) {
      console.error('Error syncing account:', err);

      await Swal.fire({
        title: 'Sync Failed',
        text: err instanceof Error ? err.message : 'Failed to sync account',
        icon: 'error',
        confirmButtonColor: '#2d65bc',
      });
    }
  };

  const handleDeleteHousingConfig = async (config: HousingConfig) => {
    const result = await Swal.fire({
      title: 'Delete Configuration?',
      text: `Are you sure you want to delete the ${config.platform_name} configuration? This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, delete it',
      cancelButtonText: 'Cancel',
    });

    if (result.isConfirmed) {
      try {
        const { error } = await supabase
          .from('housing_configs')
          .delete()
          .eq('id', config.id);

        if (error) throw error;

        await Swal.fire({
          title: 'Deleted!',
          text: `${config.platform_name} configuration has been deleted.`,
          icon: 'success',
          confirmButtonColor: '#2d65bc',
        });

        // Reload configs
        loadHousingConfigs();
      } catch (err) {
        console.error('Error deleting housing config:', err);
        await Swal.fire({
          title: 'Error',
          text: err instanceof Error ? err.message : 'Failed to delete configuration',
          icon: 'error',
          confirmButtonColor: '#2d65bc',
        });
      }
    }
  };

  // Platform connection handlers
  const handleLinkGoogleAds = () => {
    setSelectedPlatform({
      name: 'Google Ads',
      icon: 'google-ads-logo',
      handler: async () => {
        setIsLinking(true);
        setLinkingPlatform('google_ads');
        setError(null);

        try {
          if (!import.meta.env.VITE_GOOGLE_ADS_CLIENT_ID) {
            throw new Error('Google Ads API is not configured. Please contact your administrator.');
          }

          const authUrl = googleAdsAPI.generateAuthUrl();
          window.location.href = authUrl;
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to initiate Google Ads connection');
          setIsLinking(false);
          setLinkingPlatform(null);
        }
      }
    });
    setShowRuleModal(true);
  };

  // Platform connection handlers
  const handleLinkMetaAds = () => {
    const organizationId = user?.role === 'organization' ? user.id : user?.organization_id;

    if (!organizationId) {
      Swal.fire({
        title: 'Error',
        text: 'Organization ID not found. Please log in again.',
        icon: 'error'
      });
      return;
    }

    // Prepare for OAuth redirect
    setIsLinking(true);
    setLinkingPlatform('meta_ads');

    // Construct OAuth URL
    const oauthUrl = `${API_BASE_URL}/api/facebook-leads/oauth/initiate?organizationId=${organizationId}`;

    console.log(`🔗 Redirecting to Meta OAuth: ${oauthUrl}`);

    // Redirect the entire window to handle the OAuth landing on Meta's servers
    window.location.href = oauthUrl;
  };

  const handleConfigureMetaAds = (account: AdAccount) => {
    // Navigate to the centralized Meta Webhook Configuration page
    // This page lists all forms and rules for the organization
    navigate('/integrations/meta-webhook-config', {
      state: {
        highlightPageId: account.account_id
      }
    });
  };

  /*
  const handleLinkLinkedInAds = () => {
    setSelectedPlatform({
      name: 'LinkedIn Ads',
      icon: 'fab fa-linkedin',
      handler: async () => {
        setIsLinking(true);
        setLinkingPlatform('linkedin_ads');
        setError(null);

        try {
          if (!import.meta.env.VITE_LINKEDIN_ADS_CLIENT_ID) {
            throw new Error('LinkedIn Ads API is not configured. Please contact your administrator.');
          }

          const authUrl = linkedinAdsAPI.generateAuthUrl();
          window.location.href = authUrl;
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to initiate LinkedIn Ads connection');
          setIsLinking(false);
          setLinkingPlatform(null);
        }
      }
    });
    setShowRuleModal(true);
  };

  const handleLinkXAds = () => {
    setSelectedPlatform({
      name: 'X Ads',
      icon: 'fab fa-x-twitter',
      handler: async () => {
        setIsLinking(true);
        setLinkingPlatform('x_ads');
        setError(null);

        try {
          if (!import.meta.env.VITE_X_ADS_CLIENT_ID) {
            throw new Error('X Ads API is not configured. Please contact your administrator.');
          }

          const authUrl = await xAdsAPI.generateAuthUrl();
          window.location.href = authUrl;
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to initiate X Ads connection');
          setIsLinking(false);
          setLinkingPlatform(null);
        }
      }
    });
    setShowRuleModal(true);
  };
  */

  const handleRuleSelected = async (ruleId: string) => {
    try {
      if (selectedPlatform) {
        await selectedPlatform.handler(ruleId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setShowRuleModal(false);
      setSelectedPlatform(null);
    }
  };

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-4"></div>
          <div className="h-4 bg-neutral-200 rounded w-1/2 mb-8"></div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-64 bg-neutral-200 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-6">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-bullhorn text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Ad Platforms</h1>
              <p className="text-neutral-600 text-lg">
                Connect your advertising platforms to automatically import leads into your CRM
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-error/10 border border-error/20 rounded-lg p-4 mb-6">
            <div className="flex items-center">
              <i className="fas fa-exclamation-triangle text-error mr-2"></i>
              <span className="text-error font-medium">Error: {error}</span>
            </div>
          </div>
        )}
      </div>

      {/* Available Ad Platforms */}
      <div className="mb-8">
        <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Available Ad Platforms</h2>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Google Ads */}
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 rounded-xl flex items-center justify-center mr-4 shadow-lg bg-transparent">
                <img src="/google-ads-logo.png" alt="Google Ads" className="w-full h-full object-contain rounded-xl p-1" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">Google Ads</h3>
                <p className="text-neutral-600 text-sm">
                  Import leads from Google Ads campaigns
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Lead form submissions</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Campaign performance data</span>
              </div>
            </div>

            <button
              onClick={handleLinkGoogleAds}
              disabled={isLinking && linkingPlatform === 'google_ads'}
              className="w-full bg-primary text-white px-4 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center justify-center disabled:opacity-50"
            >
              <i className="fas fa-link mr-2"></i>
              {isLinking && linkingPlatform === 'google_ads' ? 'Connecting...' : 'Connect Google Ads'}
            </button>
          </div>

          {/* Meta Ads */}
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 rounded-xl flex items-center justify-center mr-4 shadow-lg bg-transparent">
                <img src="/meta-ads-logo.png" alt="Meta Ads" className="w-full h-full object-contain rounded-xl p-1" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">Meta Ads</h3>
                <p className="text-neutral-600 text-sm">
                  Import leads from Facebook & Instagram ads
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Lead form submissions</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Campaign performance data</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Audience insights & targeting</span>
              </div>
            </div>

            <button
              onClick={handleLinkMetaAds}
              disabled={isLinking && linkingPlatform === 'meta_ads'}
              className="w-full bg-primary text-white px-4 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center justify-center disabled:opacity-50"
            >
              <i className="fas fa-link mr-2"></i>
              {isLinking && linkingPlatform === 'meta_ads' ? 'Connecting...' : 'Connect Meta Ads'}
            </button>
          </div>

          {/* Housing.com */}
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 rounded-xl flex items-center justify-center mr-4 shadow-lg bg-transparent">
                <img src="/housing-logo.png" alt="Housing.com" className="w-full h-full object-contain rounded-xl" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">Housing.com</h3>
                <p className="text-neutral-600 text-sm">
                  Import leads from Housing.com platform
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Property inquiry leads</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Property listing data</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Customer contact information</span>
              </div>
            </div>

            <button
              onClick={() => setShowHousingModal(true)}
              className="w-full bg-primary text-white px-4 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center justify-center"
            >
              <i className="fas fa-link mr-2"></i>
              Connect Housing.com
            </button>
          </div>

          {/* 99acres */}
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 rounded-xl flex items-center justify-center mr-4 shadow-lg bg-transparent">
                <img src="/99acres-logo.png" alt="99acres" className="w-full h-full object-contain rounded-xl" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">99acres</h3>
                <p className="text-neutral-600 text-sm">
                  Import leads from 99acres platform
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Property inquiry leads</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Property listing data</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Customer contact information</span>
              </div>
            </div>

            <button
              onClick={() => setShow99acresModal(true)}
              className="w-full bg-primary text-white px-4 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center justify-center"
            >
              <i className="fas fa-link mr-2"></i>
              Connect 99acres
            </button>
          </div>

          {/* NoBroker */}
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 rounded-xl flex items-center justify-center mr-4 shadow-lg bg-transparent">
                <img src="/nobroker-logo.png" alt="NoBroker" className="w-full h-full object-contain rounded-xl p-1" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">NoBroker</h3>
                <p className="text-neutral-600 text-sm">
                  Import leads from NoBroker platform
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Property inquiry leads</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Property listing data</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Customer contact information</span>
              </div>
            </div>

            <button
              disabled
              className="w-full bg-neutral-300 text-neutral-500 px-4 py-3 rounded-lg cursor-not-allowed font-medium flex items-center justify-center"
            >
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>

          {/* MagicBricks */}
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 rounded-xl flex items-center justify-center mr-4 shadow-lg bg-transparent">
                <img src="/magicbricks-logo.png" alt="MagicBricks" className="w-full h-full object-contain rounded-xl p-1" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">MagicBricks</h3>
                <p className="text-neutral-600 text-sm">
                  Import leads from MagicBricks platform
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Property inquiry leads</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Property listing data</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Customer contact information</span>
              </div>
            </div>

            <button
              disabled
              className="w-full bg-neutral-300 text-neutral-500 px-4 py-3 rounded-lg cursor-not-allowed font-medium flex items-center justify-center"
            >
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>

          {/* LinkedIn Ads */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fab fa-linkedin text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">LinkedIn Ads</h3>
                <p className="text-neutral-500 text-sm">
                  Import leads from LinkedIn advertising
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Lead form submissions</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Campaign performance data</span>
              </div>
            </div>

            <button
              disabled
              className="w-full bg-neutral-300 text-neutral-500 px-4 py-3 rounded-lg cursor-not-allowed font-medium flex items-center justify-center"
            >
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>

          {/* X Ads */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fab fa-x-twitter text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">X Ads</h3>
                <p className="text-neutral-500 text-sm">
                  Import leads from X (Twitter) advertising
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Lead generation cards</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Campaign performance data</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Real-time engagement metrics</span>
              </div>
            </div>

            <button
              disabled
              className="w-full bg-neutral-300 text-neutral-500 px-4 py-3 rounded-lg cursor-not-allowed font-medium flex items-center justify-center"
            >
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>
        </div>
      </div>

      {/* Connected Accounts */}
      {(adAccounts.length > 0 || housingConfigs.length > 0) && (
        <div className="mb-8">
          <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Connected Accounts</h2>

          <div className="bg-white border border-neutral-200 rounded-lg shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-neutral-200">
                <thead className="bg-neutral-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Platform
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Account Name / Profile
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Last Sync
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-neutral-200">
                  {/* Ad Accounts */}
                  {adAccounts.map((account) => (
                    <tr
                      key={account.id}
                      className={account.platform === 'google_ads' ? 'cursor-pointer hover:bg-neutral-50' : ''}
                      onClick={() => {
                        if (account.platform === 'google_ads') {
                          navigate('/google-ads/dashboard');
                        }
                      }}
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          {account.platform === 'google_ads' ? (
                            <img src="/google-ads-logo.png" alt="Google Ads" className="w-6 h-6 mr-2 object-contain" />
                          ) : account.platform === 'meta_ads' ? (
                            <img src="/meta-ads-logo.png" alt="Meta Ads" className="w-6 h-6 mr-2 object-contain" />
                          ) : (
                            <i className="fab fa-linkedin text-lg mr-2"></i>
                          )}
                          <span className="text-sm font-medium text-neutral-900 capitalize">
                            {account.platform.replace('_', ' ')}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-neutral-900">{account.account_name}</div>
                        <div className="text-sm text-neutral-500">{account.account_id}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${account.is_active
                          ? 'bg-success/10 text-success'
                          : 'bg-neutral-100 text-neutral-800'
                          }`}>
                          {account.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                        {account.last_sync_at
                          ? new Date(account.last_sync_at).toLocaleDateString()
                          : 'Never'
                        }
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <div className="flex items-center gap-2">
                          {(account.platform === 'meta_ads') && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                // Reuse the connect logic to open modal then navigate
                                handleConfigureMetaAds(account);
                              }}
                              className="text-neutral-600 hover:text-primary transition-colors"
                              title="Configure Rules & Forms"
                            >
                              <i className="fas fa-cog"></i>
                            </button>
                          )}
                          {(account.platform === 'google_ads' || account.platform === 'meta_ads') && account.account_id !== 'pending' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSyncAccount(account);
                              }}
                              className="text-primary hover:text-primary-dark"
                              title="Sync Account"
                            >
                              <i className="fas fa-sync-alt"></i>
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteAccount(account);
                            }}
                            className="text-error hover:text-error-dark"
                            title="Delete Account"
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {/* Housing.com/99acres/NoBroker/MagicBricks Configs */}
                  {housingConfigs.map((config) => (
                    <tr key={config.id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          {config.platform_name === 'Housing.com' ? (
                            <img src="/housing-logo.png" alt="Housing.com" className="w-6 h-6 mr-2 object-contain" />
                          ) : config.platform_name === '99acres' ? (
                            <img src="/99acres-logo.png" alt="99acres" className="w-6 h-6 mr-2 object-contain" />
                          ) : config.platform_name === 'NoBroker' ? (
                            <i className="fas fa-building text-lg mr-2 text-primary"></i>
                          ) : config.platform_name === 'MagicBricks' ? (
                            <i className="fas fa-building text-lg mr-2 text-primary"></i>
                          ) : (
                            <i className="fas fa-building text-lg mr-2 text-primary"></i>
                          )}
                          <span className="text-sm font-medium text-neutral-900">
                            {config.platform_name}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-neutral-900">Profile ID: {config.profile_id}</div>
                        <div className="text-sm text-neutral-500">{config.platform_url}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.is_active
                          ? 'bg-success/10 text-success'
                          : 'bg-neutral-100 text-neutral-800'
                          }`}>
                          {config.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                        {config.updated_at
                          ? new Date(config.updated_at).toLocaleDateString()
                          : 'Never'
                        }
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => {
                              setEditingHousingConfig(config);
                              if (config.platform_name === 'Housing.com') {
                                setShowHousingModal(true);
                              } else if (config.platform_name === '99acres') {
                                setShow99acresModal(true);
                              } else if (config.platform_name === 'NoBroker') {
                                setShowNoBrokerModal(true);
                              } else if (config.platform_name === 'MagicBricks') {
                                setShowMagicBricksModal(true);
                              } else {
                                setShowHousingModal(true);
                              }
                            }}
                            className="text-primary hover:text-primary-dark"
                            title="Edit Configuration"
                          >
                            <i className="fas fa-edit"></i>
                          </button>
                          <button
                            onClick={() => handleDeleteHousingConfig(config)}
                            className="text-error hover:text-error-dark"
                            title="Delete Configuration"
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sync Result Section */}
      {lastSyncResult && (
        <div className="mb-8 bg-white border border-neutral-200 rounded-lg shadow-sm overflow-hidden">
          <div className="px-6 py-4 flex items-center justify-between bg-neutral-50 border-b border-neutral-200">
            <div>
              <h3 className="text-lg font-semibold text-neutral-900">
                Last Sync Result: {lastSyncResult.accountName}
              </h3>
              <p className="text-sm text-neutral-500">
                {lastSyncResult.timestamp.toLocaleTimeString()}
              </p>
            </div>
            <button
              onClick={() => setShowSyncJson(!showSyncJson)}
              className="flex items-center text-sm font-medium text-primary hover:text-primary-dark transition-colors"
            >
              {showSyncJson ? (
                <>
                  <i className="fas fa-chevron-up mr-2"></i>
                  Hide JSON
                </>
              ) : (
                <>
                  <i className="fas fa-chevron-down mr-2"></i>
                  Show JSON
                </>
              )}
            </button>
          </div>

          {showSyncJson && (
            <div className="p-6 bg-neutral-900 overflow-x-auto">
              <pre className="text-xs text-green-400 font-mono leading-relaxed">
                {JSON.stringify(lastSyncResult.data, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Rule Selection Modal */}
      {showRuleModal && selectedPlatform && (
        <RuleSelectionModal
          isOpen={showRuleModal}
          onClose={() => {
            setShowRuleModal(false);
            setSelectedPlatform(null);
          }}
          onRuleSelected={handleRuleSelected}
          platformName={selectedPlatform.name}
          platformIcon={selectedPlatform.icon}
        />
      )}

      {/* Housing.com Configuration Modal */}
      {showHousingModal && (
        <PlatformConfigModal
          isOpen={showHousingModal}
          onClose={() => {
            setShowHousingModal(false);
            setEditingHousingConfig(null);
          }}
          onSave={() => {
            // Reload data after save
            loadHousingConfigs();
            loadAdAccounts();
          }}
          organizationToken={user?.organization_token || user?.organization_token_inherited || ''}
          platformName="Housing.com"
          platform={editingHousingConfig ? {
            id: editingHousingConfig.id,
            platform_name: editingHousingConfig.platform_name,
            platform_url: editingHousingConfig.platform_url,
            rule_id: editingHousingConfig.rule_id,
            encryption_key: editingHousingConfig.encryption_key,
            profile_id: editingHousingConfig.profile_id,
          } : null}
        />
      )}

      {/* 99acres Configuration Modal */}
      {show99acresModal && (
        <PlatformConfigModal
          isOpen={show99acresModal}
          onClose={() => setShow99acresModal(false)}
          onSave={() => {
            // Reload data if needed
            loadHousingConfigs();
            loadAdAccounts();
          }}
          organizationToken={user?.organization_token || user?.organization_token_inherited || ''}
          platformName="99acres"
          platform={editingHousingConfig ? {
            id: editingHousingConfig.id,
            platform_name: editingHousingConfig.platform_name,
            platform_url: editingHousingConfig.platform_url,
            rule_id: editingHousingConfig.rule_id,
            encryption_key: editingHousingConfig.encryption_key,
            profile_id: editingHousingConfig.profile_id,
          } : null}
        />
      )}

      {/* NoBroker Configuration Modal */}
      {showNoBrokerModal && (
        <PlatformConfigModal
          isOpen={showNoBrokerModal}
          onClose={() => {
            setShowNoBrokerModal(false);
            setEditingHousingConfig(null);
          }}
          onSave={() => {
            loadHousingConfigs();
            loadAdAccounts();
          }}
          organizationToken={user?.organization_token || user?.organization_token_inherited || ''}
          platformName="NoBroker"
          platform={editingHousingConfig ? {
            id: editingHousingConfig.id,
            platform_name: editingHousingConfig.platform_name,
            platform_url: editingHousingConfig.platform_url,
            rule_id: editingHousingConfig.rule_id,
            encryption_key: editingHousingConfig.encryption_key,
            profile_id: editingHousingConfig.profile_id,
          } : null}
        />
      )}

      {/* MagicBricks Configuration Modal */}
      {showMagicBricksModal && (
        <PlatformConfigModal
          isOpen={showMagicBricksModal}
          onClose={() => {
            setShowMagicBricksModal(false);
            setEditingHousingConfig(null);
          }}
          onSave={() => {
            loadHousingConfigs();
            loadAdAccounts();
          }}
          organizationToken={user?.organization_token || user?.organization_token_inherited || ''}
          platformName="MagicBricks"
          platform={editingHousingConfig ? {
            id: editingHousingConfig.id,
            platform_name: editingHousingConfig.platform_name,
            platform_url: editingHousingConfig.platform_url,
            rule_id: editingHousingConfig.rule_id,
            encryption_key: editingHousingConfig.encryption_key,
            profile_id: editingHousingConfig.profile_id,
          } : null}
        />
      )}

    </div>
  );
}

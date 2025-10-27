import { useState, useEffect } from 'react';
import { API_BASE_URL } from '../../api';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { googleAdsAPI } from '../../lib/google-ads-api';
import { metaAdsAPI } from '../../lib/meta-ads-api';
import { linkedinAdsAPI } from '../../lib/linkedin-ads-api';
import { xAdsAPI } from '../../lib/x-ads-api';
import { SiGoogleads } from 'react-icons/si';
import { sendAdPlatformSyncNotification } from '../../utils/notifications';
import { useNavigate } from 'react-router-dom';
import RuleSelectionModal from '../../components/integrations/RuleSelectionModal';
import WebsiteConfigModal from '../../components/integrations/WebsiteConfigModal';
import { AssignmentService } from '../../services/assignmentService';
import { WebsiteManagementService, type Website } from '../../services/websiteManagementService';

interface AdAccount {
  id: string;
  user_id: string;
  platform: string;
  account_id: string;
  account_name: string;
  is_active: boolean;
  last_sync_at: string | null;
  created_at: string;
}

interface SyncLog {
  id: string;
  platform: string;
  sync_type: string;
  status: string;
  records_imported: number;
  error_message: string | null;
  sync_started_at: string;
  sync_completed_at: string | null;
}

export default function Integrations() {
  const { data: user, loading: profileLoading } = useProfile();
  const navigate = useNavigate();
  const [adAccounts, setAdAccounts] = useState<AdAccount[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [metaWebhookConfigs, setMetaWebhookConfigs] = useState<any[]>([]);
  const [websites, setWebsites] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);
  const [linkingPlatform, setLinkingPlatform] = useState<string | null>(null);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [showWebsiteModal, setShowWebsiteModal] = useState(false);
  const [selectedWebsite, setSelectedWebsite] = useState<Website | null>(null);
  const [selectedPlatform, setSelectedPlatform] = useState<{
    name: string;
    icon: string;
    handler: () => void;
  } | null>(null);

  // Load ad accounts, sync logs, meta webhook configs, and websites
  useEffect(() => {
    if (user?.id) {
      loadAdAccounts();
      loadSyncLogs();
      loadMetaWebhookConfigs();
      loadWebsites();
    }
  }, [user?.id]);

  const loadAdAccounts = async () => {
    try {
      const { data, error } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAdAccounts(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ad accounts');
    } finally {
      setLoading(false);
    }
  };

  const loadSyncLogs = async () => {
    try {
      const { data, error } = await supabase
        .from('ad_sync_logs')
        .select(`
          *,
          ad_accounts!inner(account_name, platform)
        `)
        .eq('ad_accounts.user_id', user?.id)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) throw error;
      setSyncLogs(data || []);
    } catch (err) {
      console.error('Failed to load sync logs:', err);
    }
  };

  const loadMetaWebhookConfigs = async () => {
    try {
      let query = supabase
        .from('meta_webhook_config')
        .select(`
          *,
          organization:users!meta_webhook_config_organization_id_fkey(name, email, role)
        `)
        .order('created_at', { ascending: false });

      // Administrators can see all configs, others only see their own
      if (user?.role !== 'administrator') {
        query = query.eq('organization_id', user?.organization_id || user?.id);
      }

      const { data, error } = await query;

      if (error) throw error;
      setMetaWebhookConfigs(data || []);
    } catch (err) {
      console.error('Failed to load Meta Webhook configs:', err);
    }
  };

  const handleDeleteMetaWebhookConfig = async (configId: string) => {
    if (!confirm('Are you sure you want to delete this Meta Webhook configuration? This action cannot be undone.')) {
      return;
    }

    try {
      const { error } = await supabase
        .from('meta_webhook_config')
        .delete()
        .eq('id', configId);

      if (error) throw error;

      // Reload configurations to update the UI
      await loadMetaWebhookConfigs();

      // Show success message
      setError(null);
      // You could add a success state here if needed
    } catch (err) {
      console.error('Failed to delete Meta Webhook config:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete Meta Webhook configuration');
    }
  };

  // Load websites for the organization
  const loadWebsites = async () => {
    if (!user?.organization_token) return;
    
    try {
      const websitesData = await WebsiteManagementService.getWebsites(user.organization_token);
      setWebsites(websitesData);
    } catch (err) {
      console.error('Failed to load websites:', err);
    }
  };

  // Handle opening website configuration modal
  const handleOpenWebsiteConfig = (website: Website | null = null) => {
    setSelectedWebsite(website);
    setShowWebsiteModal(true);
  };

  // Handle closing website configuration modal
  const handleCloseWebsiteModal = () => {
    setShowWebsiteModal(false);
    setSelectedWebsite(null);
  };

  // Handle website save
  const handleWebsiteSave = () => {
    loadWebsites();
  };

  // Handle deleting website
  const handleDeleteWebsite = async (website: Website) => {
    if (!confirm(`Are you sure you want to delete website "${website.website_name}"? This action cannot be undone.`)) {
      return;
    }

    if (!user?.organization_token) return;

    try {
      await WebsiteManagementService.deleteWebsite(user.organization_token, website.id);
      await loadWebsites();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete website');
    }
  };


  // google ads integration 

  const handleLinkGoogleAds = () => {
    setSelectedPlatform({
      name: 'Google Ads',
      icon: 'fab fa-google',
      handler: async () => {
        setIsLinking(true);
        setLinkingPlatform('google_ads');
        setError(null);

        try {
          // Check if Google Ads API is properly configured
          if (!import.meta.env.VITE_GOOGLE_ADS_CLIENT_ID) {
            throw new Error('Google Ads API is not configured. Please contact your administrator.');
          }

          // Generate OAuth2 URL and redirect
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



  // meta ads integration 
  const handleLinkMetaAds = () => {
    setSelectedPlatform({
      name: 'Meta Ads',
      icon: 'fab fa-meta',
      handler: async () => {
        setIsLinking(true);
        setLinkingPlatform('meta_ads');
        setError(null);

        try {
          // Check if Meta Ads API is properly configured
          if (!import.meta.env.VITE_META_ADS_CLIENT_ID) {
            throw new Error('Meta Ads API is not configured. Please contact your administrator.');
          }

          // Generate OAuth2 URL and redirect
          const authUrl = metaAdsAPI.generateAuthUrl();
          window.location.href = authUrl;
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to initiate Meta Ads connection');
          setIsLinking(false);
          setLinkingPlatform(null);
        }
      }
    });
    setShowRuleModal(true);
  };

  // linkedin ads integration 
  const handleLinkLinkedInAds = () => {
    setSelectedPlatform({
      name: 'LinkedIn Ads',
      icon: 'fab fa-linkedin',
      handler: async () => {
        setIsLinking(true);
        setLinkingPlatform('linkedin_ads');
        setError(null);

        try {
          // Check if LinkedIn Ads API is properly configured
          if (!import.meta.env.VITE_LINKEDIN_ADS_CLIENT_ID) {
            throw new Error('LinkedIn Ads API is not configured. Please contact your administrator.');
          }

          // Generate OAuth2 URL and redirect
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

  // X ads integration 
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

          // Generate OAuth2 URL and redirect
          const authUrl = await xAdsAPI.generateAuthUrl(); // await is required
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

  // Tata Tele integration
  const handleTataTeleConfig = () => {
    navigate('/integrations/tata-tele');
  };

  // Handle rule selection from modal
  const handleRuleSelected = async (ruleId: string) => {
    if (selectedPlatform) {
      // Store the selected rule ID for later use in OAuth callback
      // Empty string means skip rules
      if (ruleId) {
        localStorage.setItem('pending_rule_id', ruleId);
        localStorage.setItem('pending_platform', selectedPlatform.name.toLowerCase().replace(' ', '_'));
      } else {
        // Clear any existing rule selection
        localStorage.removeItem('pending_rule_id');
        localStorage.removeItem('pending_platform');
      }

      // Execute the platform-specific handler
      await selectedPlatform.handler();
    }
  };

  // Close rule modal
  const handleCloseRuleModal = () => {
    setShowRuleModal(false);
    setSelectedPlatform(null);
  };

  // Meta Webhook integration
  const handleMetaWebhookConfig = () => {
    navigate('/integrations/meta-webhook-config');
  };

  const handleUnlinkAccount = async (accountId: string) => {
    if (!confirm('Are you sure you want to unlink this account?')) return;

    try {
      const { error } = await supabase
        .from('ad_accounts')
        .delete()
        .eq('id', accountId);

      if (error) throw error;

      // Reload accounts
      await loadAdAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlink account');
    }
  };

  const handleSyncLeads = async (accountId: string) => {
    try {
      setError(null);

      // Get account details
      const account = adAccounts.find(acc => acc.id === accountId);
      if (!account) {
        throw new Error('Account not found');
      }

      // Get user information to determine organization_id
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id, organization_id, role')
        .eq('id', account.user_id)
        .single();

      if (userError) throw userError;
      if (!userData) throw new Error('User not found');

      // Determine organization_id based on user role
      const organizationId = userData.role === 'organization' ? userData.id : userData.organization_id;

      // Start sync log
      const { data: syncLog, error: logError } = await supabase
        .from('ad_sync_logs')
        .insert({
          ad_account_id: accountId,
          platform: account.platform,
          sync_type: 'leads',
          status: 'success',
          records_processed: 0,
          records_imported: 0
        })
        .select()
        .single();

      if (logError) throw logError;

      // Get fresh access token
      const { data: accountData, error: accountError } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('id', accountId)
        .single();

      if (accountError) throw accountError;

      let accessToken = accountData.access_token;

      // Check if token needs refresh (only for Google Ads)
      if (account.platform === 'google_ads' && accountData.token_expires_at && new Date(accountData.token_expires_at) <= new Date()) {
        const refreshedTokens = await googleAdsAPI.refreshAccessToken(accountData.refresh_token);
        accessToken = refreshedTokens.access_token;

        // Update stored token
        await supabase
          .from('ad_accounts')
          .update({
            access_token: refreshedTokens.access_token,
            token_expires_at: new Date(Date.now() + refreshedTokens.expires_in * 1000).toISOString()
          })
          .eq('id', accountId);
      }

      // Fetch leads based on platform
      let leads;
      if (account.platform === 'google_ads') {
        // Call backend endpoint instead of frontend API
        console.log('🔄 Calling backend to fetch Google Ads leads...');
        const backendResponse = await fetch(`${API_BASE_URL}/api/google-ads/fetch-leads`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            accessToken: accessToken,
            customerId: account.account_id,
            startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            endDate: new Date().toISOString().split('T')[0]
          })
        });

        if (!backendResponse.ok) {
          const errorData = await backendResponse.json();
          throw new Error(`Backend error: ${errorData.error}`);
        }

        const backendData = await backendResponse.json();
        leads = backendData.leads || [];
        console.log('✅ Backend returned', leads.length, 'leads');
      } else if (account.platform === 'meta_ads') {
        leads = await metaAdsAPI.getLeads(accessToken, account.account_id);
      } else if (account.platform === 'linkedin_ads') {
        leads = await linkedinAdsAPI.getLeads(accessToken, account.account_id);
      } else if (account.platform === 'x_ads') {
        leads = await xAdsAPI.getLeads(accessToken, account.account_id);
      } else {
        throw new Error(`Unsupported platform: ${account.platform}`);
      }

      // Map and insert leads into CRM
      console.log('\n🔄 Starting to process', leads.length, 'leads for database insertion...');
      console.log('📊 Account Details:', {
        accountId: account.id,
        platform: account.platform,
        accountName: account.account_name,
        accountIdFromPlatform: account.account_id
      });

      let importedCount = 0;
      for (const [index, lead] of leads.entries()) {
        try {
          console.log(`\n📝 Processing lead ${index + 1}/${leads.length}:`, {
            leadId: lead.leadId,
            campaignId: lead.campaignId,
            firstName: lead.firstName,
            lastName: lead.lastName,
            email: lead.email,
            company: lead.company,
            adPlatform: account.platform
          });

          const leadData = {
            id: `zcrm_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            first_name: lead.firstName,
            last_name: lead.lastName,
            full_name: `${lead.firstName} ${lead.lastName}`,
            email: lead.email,
            phone: lead.phone,
            company: lead.company,
            title: lead.jobTitle,
            city: lead.city,
            country: lead.country,
            postal_code: lead.postalCode,
            lead_source: account.platform === 'google_ads' ? 'Google Ads' : account.platform === 'meta_ads' ? 'Meta Ads' : account.platform === 'linkedin_ads' ? 'LinkedIn Ads' : 'X Ads',
            status: 'New',
            priority: 'Normal',
            ad_platform: account.platform,
            ad_campaign_id: lead.campaignId,
            ad_lead_id: lead.leadId,
            ad_keyword: 'keyword' in lead ? lead.keyword || null : null,
            ad_network: lead.adNetwork,
            ad_device: lead.device,
            ad_click_id: 'gclid' in lead ? lead.gclid || lead.leadId : lead.leadId, // Google uses gclid, Meta uses leadId
            created_at: lead.createdTime,
            organization_id: organizationId,
            assigned_to: null, // Will be updated below with assignment logic
          };

          // Get rule_id from ad account for assignment
          const { data: adAccount } = await supabase
            .from('ad_accounts')
            .select('rule_id')
            .eq('id', accountId)
            .single();

          // Assign lead using rules
          const assignedAgentId = await AssignmentService.assignLeadToRule(
            leadData,
            organizationId,
            adAccount?.rule_id
          );

          // Update lead data with assignment
          if (assignedAgentId) {
            (leadData as any).assigned_to = assignedAgentId;
            console.log(`🎯 Lead ${index + 1} assigned to agent: ${assignedAgentId}`);
          } else {
            console.log(`⚠️ Lead ${index + 1} not assigned - no available agents or rules`);
          }

          console.log('💾 Lead data to be saved:', JSON.stringify(leadData, null, 2));

          const { error: insertError } = await supabase
            .from('leads')
            .insert(leadData);

          if (!insertError) {
            importedCount++;
            console.log(`✅ Successfully saved lead ${index + 1} to database`);
          } else {
            console.error(`❌ Failed to save lead ${index + 1}:`, insertError);
          }
        } catch (leadError) {
          console.error(`❌ Error processing lead ${index + 1}:`, leadError);
        }
      }

      console.log(`\n🎉 Lead processing complete!`);
      console.log(`📊 Summary: ${importedCount}/${leads.length} leads successfully imported to database`);

      // Update sync log
      await supabase
        .from('ad_sync_logs')
        .update({
          status: 'success',
          records_processed: leads.length,
          records_imported: importedCount,
          sync_completed_at: new Date().toISOString()
        })
        .eq('id', syncLog.id);

      // Update account last sync time
      await supabase
        .from('ad_accounts')
        .update({
          last_sync_at: new Date().toISOString()
        })
        .eq('id', accountId);

      // Send notification for ad platform lead sync
      if (importedCount > 0 && user) {
        const organizationId = user.role === 'organization' ? user.id : user.organization_id;
        if (organizationId) {
          const platformName = account.platform === 'google_ads' ? 'Google Ads' :
            account.platform === 'meta_ads' ? 'Meta Ads' :
              account.platform === 'linkedin_ads' ? 'LinkedIn Ads' :
                account.platform === 'x_ads' ? 'X Ads' : account.platform;

          await sendAdPlatformSyncNotification({
            organizationId,
            organizationName: user.role === 'organization' ? user.name : 'Organization',
            platform: platformName,
            leadCount: importedCount
          })
        }
      }

      // Reload data
      await loadAdAccounts();
      await loadSyncLogs();

    } catch (err) {
      console.error('Sync error:', err);
      setError(err instanceof Error ? err.message : 'Failed to sync leads');

      // Update sync log with error
      try {
        await supabase
          .from('ad_sync_logs')
          .update({
            status: 'error',
            error_message: err instanceof Error ? err.message : 'Unknown error',
            sync_completed_at: new Date().toISOString()
          })
          .eq('ad_account_id', accountId)
          .eq('status', 'success'); // Update the most recent successful log
      } catch (logError) {
        console.error('Failed to update sync log:', logError);
      }
    }
  };

  const getPlatformIcon = (platform: string) => {
    switch (platform) {
      case 'google_ads':
        return <SiGoogleads className="w-6 h-6" />;
      case 'meta_ads':
        return 'fab fa-meta';
      case 'linkedin_ads':
        return 'fab fa-linkedin';
      case 'x_ads':
        return 'fab fa-x-twitter';
      case 'twitter_ads':
        return 'fab fa-x-twitter';
      case 'tiktok_ads':
        return 'fab fa-tiktok';
      case 'pinterest_ads':
        return 'fab fa-pinterest';
      case 'snapchat_ads':
        return 'fab fa-snapchat';
      case 'tata_tele':
        return 'fas fa-phone';
      default:
        return 'fas fa-chart-line';
    }
  };

  const getPlatformColor = (platform: string) => {
    switch (platform) {
      case 'google_ads':
        return 'bg-gradient-primary';
      case 'meta_ads':
        return 'bg-gradient-primary';
      case 'linkedin_ads':
        return 'bg-gradient-primary';
      case 'x_ads':
        return 'bg-gradient-to-br from-neutral-800 to-neutral-900';
      case 'twitter_ads':
        return 'bg-gradient-primary';
      case 'tiktok_ads':
        return 'bg-gradient-to-br from-black to-neutral-800';
      case 'pinterest_ads':
        return 'bg-gradient-error';
      case 'snapchat_ads':
        return 'bg-gradient-warning';
      case 'tata_tele':
        return 'bg-gradient-to-br from-blue-600 to-blue-800';
      default:
        return 'bg-primary';
    }
  };

  const getPlatformName = (platform: string) => {
    switch (platform) {
      case 'google_ads':
        return 'Google Ads';
      case 'meta_ads':
        return 'Meta Ads';
      case 'linkedin_ads':
        return 'LinkedIn Ads';
      case 'x_ads':
        return 'X Ads';
      case 'twitter_ads':
        return 'Twitter Ads';
      case 'tiktok_ads':
        return 'TikTok Ads';
      case 'pinterest_ads':
        return 'Pinterest Ads';
      case 'snapchat_ads':
        return 'Snapchat Ads';
      case 'tata_tele':
        return 'Tata Tele';
      default:
        return platform;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success':
        return 'text-success bg-success-light border-success-light';
      case 'error':
        return 'text-error bg-error-light border-error-light';
      case 'partial':
        return 'text-warning bg-warning-light border-warning-light';
      default:
        return 'text-neutral-600 bg-neutral-50 border-neutral-200';
    }
  };

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-6"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white p-6 rounded-lg shadow">
                <div className="h-4 bg-neutral-200 rounded w-3/4 mb-4"></div>
                <div className="h-3 bg-neutral-200 rounded w-1/2"></div>
              </div>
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
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-plug text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Platform Integrations</h1>
            <p className="text-neutral-600 text-lg">
              Connect your advertising platforms to automatically import leads into your CRM
            </p>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 p-4 bg-error-light border border-error-light rounded-lg">
          <div className="flex">
            <div className="flex-shrink-0">
              <i className="fas fa-exclamation-triangle text-error"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error-dark mb-1">Connection Error</h3>
              <p className="text-sm text-error">{error}</p>
            </div>
            <div className="ml-auto pl-3">
              <button
                onClick={() => setError(null)}
                className="text-red-400 hover:text-red-600 cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Available Integrations */}
      <div className="mb-8">
        <div className="flex items-center mb-6">
          <h2 className="text-2xl font-bold text-neutral-800 mr-4">Available Platforms</h2>
          <div className="flex-1 h-px bg-neutral-300"></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {/* Google Ads */}
          <div className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300 group">
            <div className="flex items-center mb-6">
              <div className={`w-16 h-16 ${getPlatformColor('google_ads')} rounded-xl flex items-center justify-center mr-4 shadow-lg group-hover:scale-105 transition-transform duration-300`}>
                {typeof getPlatformIcon('google_ads') === 'string' ? (
                  <i className={`${getPlatformIcon('google_ads')} text-white text-2xl`}></i>
                ) : (
                  <div className="text-white">{getPlatformIcon('google_ads')}</div>
                )}
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-neutral-800 mb-1">Google Ads</h3>
                <p className="text-neutral-600 text-sm">Import leads from Google Ads campaigns</p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Lead form submissions
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Campaign performance data
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Keyword tracking & analytics
              </div>
            </div>

            <button
              onClick={handleLinkGoogleAds}
              disabled={isLinking && linkingPlatform === 'google_ads'}
              className="w-full bg-primary text-white py-3 px-4 rounded-xl font-semibold text-sm hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors duration-200 cursor-pointer"
            >
              {isLinking && linkingPlatform === 'google_ads' ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Connecting...
                </>
              ) : (
                <>
                  <i className="fas fa-link mr-2"></i>
                  Connect Google Ads
                </>
              )}
            </button>
          </div>

          {/* Meta Ads */}
          <div className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300 group">
            <div className="flex items-center mb-6">
              <div className={`w-16 h-16 ${getPlatformColor('meta_ads')} rounded-xl flex items-center justify-center mr-4 shadow-lg group-hover:scale-105 transition-transform duration-300`}>
                {typeof getPlatformIcon('meta_ads') === 'string' ? (
                  <i className={`${getPlatformIcon('meta_ads')} text-white text-2xl`}></i>
                ) : (
                  <div className="text-white">{getPlatformIcon('meta_ads')}</div>
                )}
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-neutral-800 mb-1">Meta Ads</h3>
                <p className="text-neutral-600 text-sm">Import leads from Facebook & Instagram ads</p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Lead form submissions
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Campaign performance data
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Audience insights & targeting
              </div>
            </div>

            <button
              onClick={handleLinkMetaAds}
              disabled={isLinking && linkingPlatform === 'meta_ads'}
              className="w-full bg-primary text-white py-3 px-4 rounded-xl font-semibold text-sm hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors duration-200 cursor-pointer"
            >
              {isLinking && linkingPlatform === 'meta_ads' ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Connecting...
                </>
              ) : (
                <>
                  <i className="fas fa-link mr-2"></i>
                  Connect Meta Ads
                </>
              )}
            </button>
          </div>

          {/* LinkedIn Ads */}
          <div className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300 group" title="We're expanding our services - LinkedIn Ads integration coming soon!">
            <div className="flex items-center mb-6">
              <div className={`w-16 h-16 ${getPlatformColor('linkedin_ads')} rounded-xl flex items-center justify-center mr-4 shadow-lg group-hover:scale-105 transition-transform duration-300`}>
                <i className={`${getPlatformIcon('linkedin_ads')} text-white text-2xl`}></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-neutral-800 mb-1">LinkedIn Ads</h3>
                <p className="text-neutral-600 text-sm">Import leads from LinkedIn advertising</p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Lead form submissions
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Campaign performance data
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Professional audience insights
              </div>
            </div>

            <button
              // onClick={handleLinkLinkedInAds}
              disabled={true} // Temporarily disabled - LinkedIn Ads integration coming soon
              className="w-full bg-neutral-300 text-neutral-500 py-3 px-4 rounded-xl font-semibold text-sm cursor-not-allowed flex items-center justify-center"
            >
              {/* Original button content - commented out for future use
              {isLinking && linkingPlatform === 'linkedin_ads' ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Connecting...
                </>
              ) : (
                <>
                  <i className="fas fa-link mr-2"></i>
                  Connect LinkedIn Ads
                </>
              )}
              */}
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>

          {/* X Ads */}
          <div className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300 group" title="We're expanding our services - X Ads integration coming soon!">
            <div className="flex items-center mb-6">
              <div className={`w-16 h-16 ${getPlatformColor('x_ads')} rounded-xl flex items-center justify-center mr-4 shadow-lg group-hover:scale-105 transition-transform duration-300`}>
                <i className={`${getPlatformIcon('x_ads')} text-white text-2xl`}></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-neutral-800 mb-1">X Ads</h3>
                <p className="text-neutral-600 text-sm">Import leads from X (Twitter) advertising</p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Lead generation cards
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Campaign performance data
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Real-time engagement metrics
              </div>
            </div>

            <button
              // onClick={handleLinkXAds}
              disabled={true} // Temporarily disabled - X Ads integration coming soon
              className="w-full bg-neutral-300 text-neutral-500 py-3 px-4 rounded-xl font-semibold text-sm cursor-not-allowed flex items-center justify-center"
            >
              {/* Original button content - commented out for future use
              {isLinking && linkingPlatform === 'x_ads' ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Connecting...
                </>
              ) : (
                <>
                  <i className="fas fa-link mr-2"></i>
                  Connect X Ads
                </>
              )}
              */}
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>

          {/* Meta Webhook */}
          <div className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300 group">
            <div className="flex items-center mb-6">
              <div className="w-16 h-16 bg-gradient-primary rounded-xl flex items-center justify-center mr-4 shadow-lg group-hover:scale-105 transition-transform duration-300">
                <i className="fab fa-meta text-white text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-neutral-800 mb-1">Meta Webhook</h3>
                <p className="text-neutral-600 text-sm">Configure Meta Ads with your business credentials</p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Direct API integration
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Business Manager support
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Webhook-based lead import
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Organization-level management
              </div>
            </div>

            <button
              onClick={handleMetaWebhookConfig}
              className="w-full bg-primary text-white py-3 px-4 rounded-xl font-semibold text-sm hover:bg-primary-dark flex items-center justify-center transition-colors duration-200 cursor-pointer"
            >
              <i className="fas fa-cog mr-2"></i>
              Configure Meta Webhook
            </button>
          </div>

          {/* Tata Tele */}
          <div className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300 group">
            <div className="flex items-center mb-6">
              <div className={`w-16 h-16 ${getPlatformColor('tata_tele')} rounded-xl flex items-center justify-center mr-4 shadow-lg group-hover:scale-105 transition-transform duration-300`}>
                <i className={`${getPlatformIcon('tata_tele')} text-white text-2xl`}></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-neutral-800 mb-1">Tata Tele</h3>
                <p className="text-neutral-600 text-sm">Call management and tracking system</p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Inbound call routing
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Outbound calling
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Call logging & analytics
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Agent availability management
              </div>
            </div>

            <button
              onClick={handleTataTeleConfig}
              className="w-full bg-primary text-white py-3 px-4 rounded-xl font-semibold text-sm hover:bg-primary-dark flex items-center justify-center transition-colors duration-200 cursor-pointer"
            >
              <i className="fas fa-cog mr-2"></i>
              Configure Tata Tele
            </button>
          </div>

          {/* Website */}
          <div className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300 group">
            <div className="flex items-center mb-6">
              <div className="w-16 h-16 bg-gradient-primary rounded-xl flex items-center justify-center mr-4 shadow-lg group-hover:scale-105 transition-transform duration-300">
                <i className="fas fa-globe text-white text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-neutral-800 mb-1">Website</h3>
                <p className="text-neutral-600 text-sm">Capture leads directly from your website</p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Custom form submissions
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                URL-based lead routing
              </div>
              <div className="flex items-center text-neutral-600 text-sm">
                <i className="fas fa-check-circle text-success mr-3"></i>
                Automatic assignment rules
              </div>
            </div>

            <button
              onClick={() => handleOpenWebsiteConfig()}
              className="w-full bg-primary text-white py-3 px-4 rounded-xl font-semibold text-sm hover:bg-primary-dark flex items-center justify-center transition-colors duration-200 cursor-pointer"
            >
              <i className="fas fa-cog mr-2"></i>
              Configure Website
            </button>
          </div>
        </div>
      </div>

      {/* Linked Accounts */}
      {adAccounts.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center mb-6">
            <h2 className="text-2xl font-bold text-neutral-800 mr-4">Connected Accounts</h2>
            <div className="flex-1 h-px bg-neutral-300"></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {adAccounts.map((account) => (
              <div key={account.id} className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center flex-1 min-w-0">
                    <div className={`w-12 h-12 ${getPlatformColor(account.platform)} rounded-xl flex items-center justify-center mr-3 shadow-lg flex-shrink-0`}>
                      {typeof getPlatformIcon(account.platform) === 'string' ? (
                        <i className={`${getPlatformIcon(account.platform)} text-white text-lg`}></i>
                      ) : (
                        <div className="text-white">{getPlatformIcon(account.platform)}</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-bold text-neutral-800 truncate">
                        {getPlatformName(account.platform)}
                      </h3>
                      <p className="text-neutral-600 text-sm truncate">{account.account_name}</p>
                    </div>
                  </div>
                  <div className="flex items-center ml-3 flex-shrink-0">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center ${account.is_active
                      ? 'bg-success-light text-success-dark border border-success-light shadow-sm'
                      : 'bg-error-light text-error-dark border border-error-light shadow-sm'
                      }`}>
                      <i className={`fas ${account.is_active ? 'fa-check-circle' : 'fa-times-circle'} mr-1.5`}></i>
                      {account.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 mb-6">
                  <div className="flex items-center text-neutral-600 text-sm">
                    <i className="fas fa-id-card text-primary mr-3"></i>
                    <span className="font-medium">Account ID:</span>
                    <span className="ml-2 font-mono text-xs bg-neutral-100 px-2 py-1 rounded">
                      {account.account_id}
                    </span>
                  </div>
                  {account.last_sync_at && (
                    <div className="flex items-center text-neutral-600 text-sm">
                      <i className="fas fa-clock text-primary mr-3"></i>
                      <span className="font-medium">Last Sync:</span>
                      <span className="ml-2">
                        {new Date(account.last_sync_at).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex space-x-3">
                  <button
                    onClick={() => handleSyncLeads(account.id)}
                    className="flex-1 bg-primary text-white py-2 px-4 rounded-lg text-sm font-semibold hover:bg-primary-dark flex items-center justify-center transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-sync-alt mr-2"></i>
                    Sync Leads
                  </button>
                  <button
                    onClick={() => handleUnlinkAccount(account.id)}
                    className="bg-red-600 text-white py-2 px-3 rounded-lg text-sm font-semibold hover:bg-red-700 transition-colors duration-200 cursor-pointer"
                    title="Unlink Account"
                  >
                    <i className="fas fa-unlink"></i>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Meta Webhook Configurations */}
      {metaWebhookConfigs.length > 0 && (
        <div className="mb-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-neutral-800 mb-2">
              {user?.role === 'administrator' ? 'All Meta Webhook Configurations' : 'Meta Webhook Configurations'}
            </h2>
            {user?.role === 'administrator' && (
              <p className="text-neutral-600 text-sm">
                View all Meta Webhook configurations across all organizations
              </p>
            )}
            <div className="flex-1 h-px bg-neutral-300 mt-4"></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {metaWebhookConfigs.map((config) => (
              <div key={config.id} className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center flex-1 min-w-0">
                    <div className="w-12 h-12 bg-gradient-primary rounded-xl flex items-center justify-center mr-3 shadow-lg flex-shrink-0">
                      <i className="fab fa-meta text-white text-lg"></i>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-bold text-neutral-800 truncate">
                        Meta Webhook
                      </h3>
                      <p className="text-neutral-600 text-sm truncate">Page ID: {config.page_id}</p>
                      {user?.role === 'administrator' && config.organization && (
                        <p className="text-neutral-500 text-xs truncate mt-1">
                          <i className="fas fa-building mr-1"></i>
                          {config.organization.name}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 mb-6">
                  <div className="flex items-center text-neutral-600 text-sm">
                    <i className="fas fa-id-card text-primary mr-3"></i>
                    <span className="font-medium">App ID:</span>
                    <span className="ml-2 font-mono text-xs bg-neutral-100 px-2 py-1 rounded truncate">
                      {config.app_id?.substring(0, 10)}...
                    </span>
                  </div>
                  <div className="flex items-center text-neutral-600 text-sm">
                    <i className="fas fa-clock text-primary mr-3"></i>
                    <span className="font-medium">Created:</span>
                    <span className="ml-2">
                      {new Date(config.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex space-x-3">
                  <button
                    onClick={() => navigate('/integrations/meta-webhook-config')}
                    className="flex-1 bg-primary text-white py-2 px-4 rounded-lg text-sm font-semibold hover:bg-primary-dark flex items-center justify-center transition-colors duration-200"
                  >
                    <i className="fas fa-edit mr-2"></i>
                    Edit Configuration
                  </button>
                  <button
                    onClick={() => handleDeleteMetaWebhookConfig(config.id)}
                    className="bg-red-600 text-white py-2 px-3 rounded-lg text-sm font-semibold hover:bg-red-700 transition-colors duration-200"
                    title="Delete Configuration"
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Connected Websites */}
      {websites.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center mb-6">
            <h2 className="text-2xl font-bold text-neutral-800 mr-4">Connected Websites</h2>
            <div className="flex-1 h-px bg-neutral-300"></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {websites.map((website) => (
              <div key={website.id} className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center flex-1 min-w-0">
                    <div className="w-12 h-12 bg-gradient-primary rounded-xl flex items-center justify-center mr-3 shadow-lg flex-shrink-0">
                      <i className="fas fa-globe text-white text-lg"></i>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-bold text-neutral-800 truncate">
                        {website.website_name}
                      </h3>
                      <p className="text-neutral-600 text-sm truncate">{website.website_url}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 mb-6">
                  <div className="flex items-center text-neutral-600 text-sm">
                    <i className="fas fa-link text-primary mr-3"></i>
                    <span className="font-medium">URL:</span>
                    <span className="ml-2 font-mono text-xs bg-neutral-100 px-2 py-1 rounded truncate">
                      {website.website_url.substring(0, 20)}...
                    </span>
                  </div>
                  {website.rule_id && (
                    <div className="flex items-center text-neutral-600 text-sm">
                      <i className="fas fa-user-tie text-primary mr-3"></i>
                      <span className="font-medium">Assignment Rule:</span>
                      <span className="ml-2 text-xs bg-primary-100 text-primary-800 px-2 py-1 rounded">
                        Configured
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex space-x-3">
                  <button
                    onClick={() => handleOpenWebsiteConfig(website)}
                    className="flex-1 bg-primary text-white py-2 px-4 rounded-lg text-sm font-semibold hover:bg-primary-dark flex items-center justify-center transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-edit mr-2"></i>
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteWebsite(website)}
                    className="bg-red-600 text-white py-2 px-3 rounded-lg text-sm font-semibold hover:bg-red-700 transition-colors duration-200 cursor-pointer"
                    title="Delete Website"
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Sync Activity */}
      {syncLogs.length > 0 && (
        <div>
          <div className="flex items-center mb-6">
            <h2 className="text-2xl font-bold text-neutral-800 mr-4">Recent Sync Activity</h2>
            <div className="flex-1 h-px bg-neutral-300"></div>
          </div>
          <div className="bg-white rounded-lg shadow-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-neutral-200">
                <thead className="bg-neutral-50">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                      <i className="fas fa-chart-line mr-2"></i>
                      Platform
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                      <i className="fas fa-tasks mr-2"></i>
                      Type
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                      <i className="fas fa-info-circle mr-2"></i>
                      Status
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                      <i className="fas fa-database mr-2"></i>
                      Records
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">
                      <i className="fas fa-calendar mr-2"></i>
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-neutral-200">
                  {syncLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-neutral-50 transition-colors duration-200">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center mr-3">
                            {typeof getPlatformIcon(log.platform) === 'string' ? (
                              <i className={`${getPlatformIcon(log.platform)} text-white text-sm`}></i>
                            ) : (
                              <div className="text-white scale-75">{getPlatformIcon(log.platform)}</div>
                            )}
                          </div>
                          <div className="text-sm font-semibold text-neutral-900">
                            {getPlatformName(log.platform)}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-600 capitalize">
                        <span className="bg-primary-100 text-primary-800 px-2 py-1 rounded-full text-xs font-semibold">
                          {log.sync_type}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getStatusColor(log.status)}`}>
                          <i className={`fas ${log.status === 'success' ? 'fa-check-circle' :
                            log.status === 'error' ? 'fa-exclamation-circle' :
                              'fa-clock'
                            } mr-1`}></i>
                          {log.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900 font-semibold">
                        <span className="bg-success-light text-success-dark px-2 py-1 rounded-full text-xs">
                          {log.records_imported} imported
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                        <div className="flex items-center">
                          <i className="fas fa-clock mr-2 text-primary"></i>
                          {new Date(log.sync_started_at).toLocaleDateString()}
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

      {/* Rule Selection Modal */}
      {showRuleModal && selectedPlatform && (
        <RuleSelectionModal
          isOpen={showRuleModal}
          onClose={handleCloseRuleModal}
          onRuleSelected={handleRuleSelected}
          platformName={selectedPlatform.name}
          platformIcon={selectedPlatform.icon}
        />
      )}

      {/* Website Configuration Modal */}
      {showWebsiteModal && user?.organization_token && (
        <WebsiteConfigModal
          isOpen={showWebsiteModal}
          onClose={handleCloseWebsiteModal}
          onSave={handleWebsiteSave}
          organizationToken={user.organization_token}
          website={selectedWebsite}
        />
      )}
    </div>
  );
}

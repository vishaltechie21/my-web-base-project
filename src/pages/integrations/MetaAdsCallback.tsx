import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { metaAdsAPI } from '../../lib/meta-ads-api';

export default function MetaAdsCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: user, loading: profileLoading } = useProfile();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    // Only process OAuth callback when user profile is loaded
    if (!profileLoading && user?.id) {
      handleOAuthCallback();
    } else if (!profileLoading && !user?.id) {
      setError('User not authenticated');
      setStatus('error');
    }
  }, [user, profileLoading]);

  const handleOAuthCallback = async () => {
    try {
      const code = searchParams.get('code');
      const error = searchParams.get('error');
      // const state = searchParams.get('state'); // TODO: Implement state validation for security

      console.log('Meta OAuth callback received:', { code: !!code, error });

      if (error) {
        throw new Error(`OAuth error: ${error}`);
      }

      if (!code) {
        throw new Error('No authorization code received');
      }

      // Check if user is available
      if (!user?.id) {
        throw new Error('User not authenticated');
      }

      console.log('Exchanging code for tokens...');
      // Exchange code for tokens
      const tokens = await metaAdsAPI.exchangeCodeForTokens(code);
      console.log('Tokens received:', { hasAccessToken: !!tokens.access_token });

      // Get long-lived token
      console.log('Getting long-lived token...');
      const longLivedTokens = await metaAdsAPI.getLongLivedToken(tokens.access_token);
      console.log('Long-lived token received:', { hasAccessToken: !!longLivedTokens.access_token });

      const pendingPlatform = localStorage.getItem('pending_platform');
      console.log('Pending platform:', pendingPlatform);

      if (pendingPlatform === 'meta_leads') {
        // Handle Leads/Pages flow
        console.log('Fetching Facebook Pages...');
        const pages = await metaAdsAPI.getPages(longLivedTokens.access_token);
        console.log('Pages received:', pages.length);

        if (pages.length === 0) {
          throw new Error('No Facebook Pages found or no access granted');
        }

        // Use the first page for now
        // In production, asking the user to select is better
        const page = pages[0];
        console.log(`Connecting Page: ${page.name} (${page.id})`);

        // Check if config already exists
        const { data: existingConfig } = await supabase
          .from('meta_webhook_config')
          .select('id')
          .eq('organization_id', user.organization_id || user.id)
          .eq('page_id', page.id)
          .single();

        let dbError;

        const configData = {
          organization_id: user.organization_id || user.id,
          app_id: import.meta.env.VITE_META_ADS_CLIENT_ID || 'unknown',
          app_secret: import.meta.env.VITE_META_ADS_CLIENT_SECRET || 'hidden',
          page_id: page.id,
          page_token: page.access_token, // Page Access Token (Long-lived if user token was long-lived? No, usually exchanged)
          // Actually, /me/accounts returns tokens. If user token is long-lived, these page tokens are usually long-lived/permanent.
          updated_at: new Date().toISOString()
        };

        if (existingConfig) {
          const { error } = await supabase
            .from('meta_webhook_config')
            .update(configData)
            .eq('id', existingConfig.id);
          dbError = error;
        } else {
          const { error } = await supabase
            .from('meta_webhook_config')
            .insert(configData);
          dbError = error;
        }

        if (dbError) {
          console.error('Database error:', dbError);
          throw new Error(`Database error: ${dbError.message}`);
        }

        console.log('Page connected successfully');
        setSuccessMessage(`Successfully connected page: ${page.name}`);

      } else {
        // Default: Meta Ads Account flow
        // Get Meta Ads accounts
        console.log('Fetching Meta Ads accounts...');
        const accounts = await metaAdsAPI.getAccounts(longLivedTokens.access_token);
        console.log('Accounts received:', accounts.length);

        if (accounts.length === 0) {
          throw new Error('No Meta Ads accounts found');
        }

        // For now, we'll link the first account
        const account = accounts[0];

        // Get selected rule ID from localStorage
        const selectedRuleId = localStorage.getItem('pending_rule_id');
        console.log('Selected rule ID:', selectedRuleId);

        console.log('Storing account in database...');
        // Store account in database
        const { error: dbError } = await supabase
          .from('ad_accounts')
          .upsert({
            user_id: user.id,
            platform: 'meta_ads',
            account_id: account.accountId,
            account_name: account.accountName,
            refresh_token: longLivedTokens.access_token, // Meta uses long-lived tokens
            access_token: longLivedTokens.access_token,
            token_expires_at: longLivedTokens.expires_in
              ? new Date(Date.now() + longLivedTokens.expires_in * 1000).toISOString()
              : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(), // Default to 60 days if expires_in is missing
            rule_id: selectedRuleId, // Add rule assignment
            // Fields required by strict DB constraint chk_meta_ads_manual_config
            app_id: import.meta.env.VITE_META_ADS_CLIENT_ID || '',
            app_secret: import.meta.env.VITE_META_ADS_CLIENT_SECRET || '',
            page_id: 'oauth_managed', // Placeholder for OAuth flow
            page_token: 'oauth_managed', // Placeholder for OAuth flow
            platform_data: {
              business_id: account.businessId,
              currency: account.currency,
              timezone: account.timezone,
              account_type: account.accountType
            }
          }, {
            onConflict: 'user_id,platform,account_id'
          });

        if (dbError) {
          console.error('Database error:', dbError);
          throw new Error(`Database error: ${dbError.message}`);
        }
        console.log('Ad Account linked successfully');
      }

      setStatus('success');

      // Clean up localStorage
      localStorage.removeItem('pending_rule_id');
      localStorage.removeItem('pending_platform');

      // Redirect to integrations page after 2 seconds
      setTimeout(() => {
        navigate('/integrations');
      }, 2000);

    } catch (err) {
      console.error('Meta OAuth callback error:', err);
      setError(err instanceof Error ? err.message : 'Unknown error occurred');
      setStatus('error');
    }
  };

  if (status === 'loading' || profileLoading) {
    return (
      <div className="min-h-screen bg-theme flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-theme-primary mb-2">
            {profileLoading ? 'Loading user profile...' : 'Connecting to Meta Ads'}
          </h2>
          <p className="text-theme-secondary">
            {profileLoading ? 'Please wait while we load your profile...' : 'Please wait while we set up your account...'}
          </p>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen bg-theme flex items-center justify-center">
        <div className="max-w-md mx-auto text-center">
          <div className="bg-error-light border border-error-light rounded-lg p-6">
            <div className="text-error text-4xl mb-4">
              <i className="fa-solid fa-exclamation-triangle"></i>
            </div>
            <h2 className="text-xl font-semibold text-error-dark mb-2">Connection Failed</h2>
            <p className="text-error mb-4">{error}</p>
            <button
              onClick={() => navigate('/integrations')}
              className="bg-error text-white px-4 py-2 rounded-md hover:bg-error-dark"
            >
              Back to Integrations
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-theme flex items-center justify-center">
      <div className="max-w-md mx-auto text-center">
        <div className="bg-success-light border border-success-light rounded-lg p-6">
          <div className="text-success text-4xl mb-4">
            <i className="fa-solid fa-check-circle"></i>
          </div>
          <h2 className="text-xl font-semibold text-success-dark mb-2">Successfully Connected!</h2>
          <p className="text-success mb-4">
            {successMessage || "Your connection has been linked successfully. You'll be redirected to the integrations page shortly."}
          </p>
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-success mx-auto"></div>
        </div>
      </div>
    </div>
  );
}

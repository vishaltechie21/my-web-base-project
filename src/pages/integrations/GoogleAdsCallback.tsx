import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '../../api';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { googleAdsAPI } from '../../lib/google-ads-api';

export default function GoogleAdsCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: user, loading: profileLoading } = useProfile();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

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

      console.log('OAuth callback received:', { code: !!code, error });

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
      const tokens = await googleAdsAPI.exchangeCodeForTokens(code);
      console.log('Tokens received:', { hasAccessToken: !!tokens.access_token, hasRefreshToken: !!tokens.refresh_token });
      
      console.log('Storing tokens in database for backend processing...');
      
      // Check if account already exists
      const { data: existingAccount } = await supabase
        .from('ad_accounts')
        .select('*')
        .eq('user_id', user.id)
        .eq('platform', 'google_ads')
        .eq('account_id', 'pending')
        .single();

      // Get selected rule ID from localStorage (null if skipped)
      const selectedRuleId = localStorage.getItem('pending_rule_id');
      console.log('Selected rule ID:', selectedRuleId || 'No rule selected (skipped)');

      let dbError;
      if (existingAccount) {
        console.log('Updating existing pending account...');
        // Update existing account
        const { error } = await supabase
          .from('ad_accounts')
          .update({
            refresh_token: tokens.refresh_token,
            access_token: tokens.access_token,
            token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
            rule_id: selectedRuleId, // Add rule assignment
            platform_data: {
              status: 'pending_account_fetch',
              tokens_exchanged: true
            }
          })
          .eq('id', existingAccount.id);
        dbError = error;
      } else {
        console.log('Creating new account...');
        // Create new account
        const { error } = await supabase
          .from('ad_accounts')
          .insert({
            user_id: user.id,
            platform: 'google_ads',
            account_id: 'pending', // Will be updated by backend
            account_name: 'Google Ads Account', // Will be updated by backend
            refresh_token: tokens.refresh_token,
            access_token: tokens.access_token,
            token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
            rule_id: selectedRuleId, // Add rule assignment
            platform_data: {
              status: 'pending_account_fetch',
              tokens_exchanged: true
            }
          });
        dbError = error;
      }

      if (dbError) {
        console.error('Database error:', dbError);
        throw new Error(`Database error: ${dbError.message}`);
      }

      console.log('Tokens stored successfully - calling backend to fetch account details...');
      
      // Call backend to fetch Google Ads accounts
     
      try {
        const backendResponse = await fetch(`${API_BASE_URL}/api/google-ads/fetch-accounts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            accessToken: tokens.access_token,
            userId: user.id
          })
        });

        if (backendResponse.ok) {
          const result = await backendResponse.json();
          console.log('✅ Backend successfully fetched account details:', result);
          setStatus('success');
        } else {
          const error = await backendResponse.json();
          console.error('❌ Backend error:', error);
          throw new Error(`Backend error: ${error.error}`);
        }
      } catch (backendError) {
        console.error('❌ Failed to call backend:', backendError);
        throw new Error(`Failed to fetch account details: ${backendError instanceof Error ? backendError.message : 'Unknown error'}`);
      }
      
      // Clean up localStorage
      localStorage.removeItem('pending_rule_id');
      localStorage.removeItem('pending_platform');

      // Redirect to integrations page after 2 seconds
      setTimeout(() => {
        navigate('/integrations');
      }, 2000);

    } catch (err) {
      console.error('OAuth callback error:', err);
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
            {profileLoading ? 'Loading user profile...' : 'Connecting to Google Ads'}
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
            Your Google Ads account has been linked successfully! Account details have been fetched and stored. You'll be redirected to the integrations page shortly.
          </p>
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-success mx-auto"></div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../supabase/lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { googleAdsAPI } from '../lib/google-ads-api';

export default function GoogleAdsCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: user } = useProfile();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    handleOAuthCallback();
  }, []);

  const handleOAuthCallback = async () => {
    try {
      const code = searchParams.get('code');
      const error = searchParams.get('error');
      // const state = searchParams.get('state'); // TODO: Implement state validation for security

      if (error) {
        throw new Error(`OAuth error: ${error}`);
      }

      if (!code) {
        throw new Error('No authorization code received');
      }

      // Exchange code for tokens
      const tokens = await googleAdsAPI.exchangeCodeForTokens(code);
      
      // Get Google Ads accounts
      const accounts = await googleAdsAPI.getAccounts(tokens.access_token);
      
      if (accounts.length === 0) {
        throw new Error('No Google Ads accounts found');
      }

      // For now, we'll link the first account
      // In production, you might want to show a selection UI
      const account = accounts[0];

      // Store account in database
      const { error: dbError } = await supabase
        .from('ad_accounts')
        .insert({
          user_id: user?.id,
          platform: 'google_ads',
          account_id: account.customerId,
          account_name: account.descriptiveName,
          refresh_token: tokens.refresh_token,
          access_token: tokens.access_token,
          token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
          platform_data: {
            customer_id: account.customerId,
            currency: account.currencyCode,
            timezone: account.timeZone,
            manager: account.manager
          }
        });

      if (dbError) {
        throw new Error(`Database error: ${dbError.message}`);
      }

      setStatus('success');
      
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

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-slate-800 mb-2">Connecting to Google Ads</h2>
          <p className="text-slate-600">Please wait while we set up your account...</p>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center">
          <div className="bg-red-50 border border-red-200 rounded-lg p-6">
            <div className="text-red-400 text-4xl mb-4">
              <i className="fa-solid fa-exclamation-triangle"></i>
            </div>
            <h2 className="text-xl font-semibold text-red-800 mb-2">Connection Failed</h2>
            <p className="text-red-600 mb-4">{error}</p>
            <button
              onClick={() => navigate('/integrations')}
              className="bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700"
            >
              Back to Integrations
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="max-w-md mx-auto text-center">
        <div className="bg-green-50 border border-green-200 rounded-lg p-6">
          <div className="text-green-400 text-4xl mb-4">
            <i className="fa-solid fa-check-circle"></i>
          </div>
          <h2 className="text-xl font-semibold text-green-800 mb-2">Successfully Connected!</h2>
          <p className="text-green-600 mb-4">
            Your Google Ads account has been linked successfully. You'll be redirected to the integrations page shortly.
          </p>
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-green-600 mx-auto"></div>
        </div>
      </div>
    </div>
  );
}

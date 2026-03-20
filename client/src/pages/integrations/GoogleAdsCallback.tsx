import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '../../api';
import { supabase } from '../../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { googleAdsAPI } from '../../lib/google-ads-api';

interface GoogleAdsAccount {
  customerId: string;
  descriptiveName: string;
  currencyCode: string;
  timeZone: string;
  manager: boolean;
}

export default function GoogleAdsCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: user, loading: profileLoading } = useProfile();
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'selecting'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [availableAccounts, setAvailableAccounts] = useState<GoogleAdsAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  useEffect(() => {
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
          
          // Check if multiple accounts require selection
          if (result.requiresSelection && result.accounts && result.accounts.length > 1) {
            console.log(`📊 Multiple accounts found (${result.accounts.length}), showing selection UI`);
            setAvailableAccounts(result.accounts);
            setAccessToken(tokens.access_token);
            setStatus('selecting');
            return; // Don't redirect yet, wait for user selection
          }
          
          // Single account or already selected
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

    // Only process OAuth callback when user profile is loaded
    if (!profileLoading && user?.id) {
      handleOAuthCallback();
    } else if (!profileLoading && !user?.id) {
      setError('User not authenticated');
      setStatus('error');
    }
  }, [user, profileLoading, searchParams, navigate]);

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

  const handleAccountSelection = async () => {
    if (!selectedAccountId || !accessToken || !user?.id) {
      setError('Please select an account');
      return;
    }

    try {
      setStatus('loading');
      
      // Call backend to connect the selected account
      const backendResponse = await fetch(`${API_BASE_URL}/api/google-ads/fetch-accounts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          accessToken: accessToken,
          userId: user.id,
          selectedCustomerId: selectedAccountId
        })
      });

      if (backendResponse.ok) {
        const result = await backendResponse.json();
        console.log('✅ Backend successfully connected selected account:', result);
        setStatus('success');
        
        // Clean up and redirect
        localStorage.removeItem('pending_rule_id');
        localStorage.removeItem('pending_platform');
        
        setTimeout(() => {
          navigate('/integrations');
        }, 2000);
      } else {
        const error = await backendResponse.json();
        throw new Error(`Backend error: ${error.error}`);
      }
    } catch (err) {
      console.error('❌ Failed to connect selected account:', err);
      setError(err instanceof Error ? err.message : 'Failed to connect selected account');
      setStatus('error');
    }
  };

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

  if (status === 'selecting') {
    return (
      <div className="min-h-screen bg-theme flex items-center justify-center p-4">
        <div className="max-w-2xl w-full">
          <div className="bg-background-secondary border border rounded-lg p-6 shadow-lg">
            <div className="text-primary text-4xl mb-4 text-center">
              <i className="fas fa-building"></i>
            </div>
            <h2 className="text-2xl font-semibold text-neutral-800 mb-2 text-center">
              Select Google Ads Account
            </h2>
            <p className="text-neutral-600 mb-6 text-center">
              We found {availableAccounts.length} Google Ads account(s). Please select the one you want to connect:
            </p>
            
            <div className="space-y-3 mb-6">
              {availableAccounts.map((account) => (
                <div
                  key={account.customerId}
                  onClick={() => setSelectedAccountId(account.customerId)}
                  className={`p-4 border-2 rounded-lg cursor-pointer transition-all ${
                    selectedAccountId === account.customerId
                      ? 'border-primary bg-primary bg-opacity-10'
                      : 'border-neutral-300 hover:border-primary hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-neutral-800">
                        {account.descriptiveName}
                      </h3>
                      <p className="text-sm text-neutral-600">
                        Account ID: {account.customerId}
                      </p>
                      {account.currencyCode && (
                        <p className="text-sm text-neutral-500">
                          Currency: {account.currencyCode} • Timezone: {account.timeZone}
                        </p>
                      )}
                    </div>
                    <div className="ml-4">
                      {selectedAccountId === account.customerId ? (
                        <i className="fas fa-check-circle text-primary text-2xl"></i>
                      ) : (
                        <i className="far fa-circle text-neutral-400 text-2xl"></i>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => navigate('/integrations')}
                className="flex-1 bg-neutral-200 text-neutral-800 px-4 py-2 rounded-md hover:bg-neutral-300"
              >
                Cancel
              </button>
              <button
                onClick={handleAccountSelection}
                disabled={!selectedAccountId}
                className={`flex-1 px-4 py-2 rounded-md ${
                  selectedAccountId
                    ? 'bg-primary text-white hover:bg-primary-dark'
                    : 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                }`}
              >
                Connect Selected Account
              </button>
            </div>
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

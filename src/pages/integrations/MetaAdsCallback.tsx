import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

/* ============================
   Meta Ads OAuth Callback Page
   ✅ SECURE: All OAuth processing happens on backend
   Frontend just displays success/error from backend redirect
============================ */

export default function MetaAdsCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    /* ============================
       Handle Backend OAuth Callback Result
       Backend has already:
       1. ✅ Exchanged code for user token
       2. ✅ Verified permissions
       3. ✅ Fetched pages
       4. ✅ Stored page access tokens
    ============================ */
    const handleBackendCallback = async () => {
      try {
        // 1. Check if this is a direct redirect from Meta (contains 'code')
        const code = searchParams.get('code');
        const state = searchParams.get('state'); // This is our organizationId

        if (code && state) {
          console.log('📦 Received code from Meta, forwarding to backend...');

          // Use VITE_BACKEND_URL if available, otherwise assume backend is on the same origin (production behavior)
          const backendBaseUrl = import.meta.env.VITE_BACKEND_URL || window.location.origin;

          // Forward the code and state to our backend controller
          window.location.href = `${backendBaseUrl}/api/integrations/meta/callback?code=${code}&state=${state}`;
          return;
        }

        // 2. Check if this is the final redirect back from our backend (contains 'status')
        const callbackStatus = searchParams.get('status');
        const oauthError = searchParams.get('error');
        const pageName = searchParams.get('page_name');

        if (oauthError || callbackStatus === 'error') {
          throw new Error(oauthError || 'OAuth process failed');
        }

        if (callbackStatus === 'success') {
          setSuccessMessage(
            pageName
              ? `Successfully connected page: ${decodeURIComponent(pageName)}`
              : 'Successfully connected to Meta!'
          );
          setStatus('success');

          // Clean up localStorage
          localStorage.removeItem('pending_platform');

          // Redirect to integrations page after 2 seconds
          setTimeout(() => {
            navigate('/integrations');
          }, 2000);
        } else {
          // If we have neither code nor status, something is wrong
          if (!code) {
            throw new Error('No authorization code or status found');
          }
        }
      } catch (err) {
        console.error('Meta OAuth Callback Error:', err);
        setError(err instanceof Error ? err.message : 'Unknown error');
        setStatus('error');
      }
    };

    handleBackendCallback();
  }, [searchParams, navigate]);

  /* ============================
     UI STATES
  ============================ */

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-theme flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-theme-primary mb-2">
            Connecting to Meta
          </h2>
          <p className="text-theme-secondary">
            Please wait while we complete the connection...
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
            <h2 className="text-xl font-semibold text-error-dark mb-2">
              Connection Failed
            </h2>
            <p className="text-error mb-4">{error}</p>
            <button
              onClick={() => navigate('/integrations')}
              className="bg-error text-white px-4 py-2 rounded-md"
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
          <h2 className="text-xl font-semibold text-success-dark mb-2">
            Successfully Connected!
          </h2>
          <p className="text-success mb-4">
            {successMessage}
          </p>
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-success mx-auto"></div>
        </div>
      </div>
    </div>
  );
}

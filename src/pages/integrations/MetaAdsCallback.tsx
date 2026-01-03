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
      const oauthError = searchParams.get('error');

      if (oauthError) throw new Error(oauthError);
      if (!code) throw new Error('Authorization code not received');
      if (!user?.id) throw new Error('User not authenticated');

      /* ============================
         Exchange Token
      ============================ */

      const shortLived = await metaAdsAPI.exchangeCodeForTokens(code);
      const longLived = await metaAdsAPI.getLongLivedToken(shortLived.access_token);

      /* ============================
         Fetch Pages
      ============================ */

      const pages = await metaAdsAPI.getPages(longLived.access_token);
      if (!pages.length) {
        throw new Error('No Facebook Pages found or permission not granted');
      }

      // For now auto-pick first page
      const page = pages[0];

      /* ============================
         Save Page Config
      ============================ */

      const organizationId = user.organization_id || user.id;

      const { data: existingConfig } = await supabase
        .from('meta_webhook_config')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('page_id', page.pageId)
        .single();

      const payload = {
        organization_id: organizationId,
        app_id: import.meta.env.VITE_META_ADS_CLIENT_ID || '',
        app_secret: import.meta.env.VITE_META_ADS_CLIENT_SECRET || '',
        page_id: page.pageId,
        page_token: page.pageAccessToken,
        updated_at: new Date().toISOString(),
      };

      let dbError;

      if (existingConfig) {
        const { error } = await supabase
          .from('meta_webhook_config')
          .update(payload)
          .eq('id', existingConfig.id);
        dbError = error;
      } else {
        const { error } = await supabase
          .from('meta_webhook_config')
          .insert(payload);
        dbError = error;
      }

      if (dbError) throw dbError;

      setSuccessMessage(`Successfully connected page: ${page.pageName}`);
      setStatus('success');

      localStorage.removeItem('pending_platform');

      setTimeout(() => {
        navigate('/integrations');
      }, 2000);

    } catch (err) {
      console.error('Meta OAuth Error:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setStatus('error');
    }
  };

  /* ============================
     UI STATES
  ============================ */

  if (status === 'loading' || profileLoading) {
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

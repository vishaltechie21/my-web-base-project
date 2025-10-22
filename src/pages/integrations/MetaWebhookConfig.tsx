import { useState, useEffect } from 'react';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';

interface MetaWebhookConfig {
  id?: string;
  organization_id: string;
  app_id: string;
  app_secret: string;
  page_id: string;
  page_token: string;
  created_at?: string;
  updated_at?: string;
}

export default function MetaWebhookConfig() {
  const { data: user, loading: profileLoading } = useProfile();
  const [config, setConfig] = useState<MetaWebhookConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state - only the 4 core fields
  const [formData, setFormData] = useState({
    app_id: '',
    app_secret: '',
    page_id: '',
    page_token: ''
  });

  // Load existing config
  const loadConfig = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('meta_webhook_config')
        .select('*')
        .eq('organization_id', user?.id)
        .single();

      if (error && error.code !== 'PGRST116') {
        throw error;
      }

      if (data) {
        setConfig(data);
        setFormData({
          app_id: data.app_id,
          app_secret: data.app_secret,
          page_id: data.page_id,
          page_token: data.page_token
        });
      }
    } catch (err) {
      console.error('Error loading Meta webhook config:', err);
      setError('Failed to load Meta webhook configuration');
    } finally {
      setLoading(false);
    }
  };

  // Save configuration
  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      // Validate required fields
      if (!formData.app_id || !formData.app_secret || 
          !formData.page_id || !formData.page_token) {
        setError('Please fill in all required fields');
        return;
      }

      const configData = {
        organization_id: user?.id, // Current user's organization ID
        app_id: formData.app_id,
        app_secret: formData.app_secret,
        page_id: formData.page_id,
        page_token: formData.page_token,
        updated_at: new Date().toISOString()
      };

      if (config) {
        // Update existing config
        const { error } = await supabase
          .from('meta_webhook_config')
          .update(configData)
          .eq('id', config.id);

        if (error) throw error;
      } else {
        // Create new config
        const { error } = await supabase
          .from('meta_webhook_config')
          .insert(configData);

        if (error) throw error;
      }

      setSuccess('Meta webhook configuration saved successfully!');
      await loadConfig();
    } catch (err) {
      console.error('Error saving Meta webhook config:', err);
      setError('Failed to save Meta webhook configuration');
    } finally {
      setSaving(false);
    }
  };

  // Test connection
  const handleTestConnection = async () => {
    try {
      setError(null);
      
      // Test Facebook API connection
      const response = await fetch(`https://graph.facebook.com/v18.0/${formData.page_id}?access_token=${formData.page_token}`);
      
      if (response.ok) {
        setSuccess('✅ Connection successful! Meta Ads configuration is working.');
      } else {
        const errorData = await response.json();
        throw new Error(`Connection failed: ${errorData.error?.message || 'Unknown error'}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection test failed');
    }
  };

  useEffect(() => {
    if (user?.id) {
      loadConfig();
    }
  }, [user?.id]);

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-6"></div>
          <div className="bg-white p-6 rounded-lg shadow">
            <div className="h-4 bg-neutral-200 rounded w-3/4 mb-4"></div>
            <div className="h-3 bg-neutral-200 rounded w-1/2"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fab fa-meta text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Meta Webhook Configuration</h1>
            <p className="text-neutral-600 text-lg">
              Configure Meta Ads integration for your organization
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
              <h3 className="text-sm font-medium text-error-dark mb-1">Configuration Error</h3>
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

      {/* Success Message */}
      {success && (
        <div className="mb-6 p-4 bg-success-light border border-success-light rounded-lg">
          <div className="flex">
            <div className="flex-shrink-0">
              <i className="fas fa-check-circle text-success"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-success-dark mb-1">Success</h3>
              <p className="text-sm text-success">{success}</p>
            </div>
            <div className="ml-auto pl-3">
              <button
                onClick={() => setSuccess(null)}
                className="text-green-400 hover:text-green-600 cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Configuration Form */}
      <div className="bg-white rounded-lg shadow-lg p-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-neutral-800 mb-2">Meta Ads Settings</h2>
          <p className="text-neutral-600">
            Enter your Meta Ads credentials to enable webhook-based lead import functionality
          </p>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-600">App ID *</label>
              <input
                type="text"
                placeholder="Enter Meta App ID"
                value={formData.app_id}
                onChange={(e) => setFormData(prev => ({ ...prev, app_id: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-600">App Secret *</label>
              <input
                type="password"
                placeholder="Enter Meta App Secret"
                value={formData.app_secret}
                onChange={(e) => setFormData(prev => ({ ...prev, app_secret: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-600">Page ID *</label>
              <input
                type="text"
                placeholder="Enter Facebook Page ID"
                value={formData.page_id}
                onChange={(e) => setFormData(prev => ({ ...prev, page_id: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-600">Page Token *</label>
              <input
                type="password"
                placeholder="Enter Facebook Page Access Token"
                value={formData.page_token}
                onChange={(e) => setFormData(prev => ({ ...prev, page_token: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                required
              />
            </div>
          </div>

          <div className="flex space-x-4">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200"
            >
              {saving ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Saving...
                </>
              ) : (
                <>
                  <i className="fas fa-save mr-2"></i>
                  {config ? 'Update Configuration' : 'Save Configuration'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={saving || !formData.app_id || !formData.page_token}
              className="px-6 py-3 bg-success text-white font-semibold rounded-lg hover:bg-success-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200"
            >
              <i className="fas fa-plug mr-2"></i>
              Test Connection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

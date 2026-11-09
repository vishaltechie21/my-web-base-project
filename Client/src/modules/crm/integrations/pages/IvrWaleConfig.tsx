import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, PRODUCTION_API_BASE_URL } from '@core/http/api';
import { supabase } from '@core/supabase/client';
import { useProfile } from '@shared/hooks/useProfile';
import Swal from 'sweetalert2';

interface IvrWaleConfigData {
  id?: string;
  organization_id: string;
  platform_name: string;
  provider: string;
  api_token: string;
  did_number: string;
  virtual_number: string;
  webhook_url: string;
  webhook_secret: string;
  status: string;
}

export default function IvrWaleConfig() {
  const { data: user, loading: profileLoading } = useProfile();
  const navigate = useNavigate();
  const [config, setConfig] = useState<IvrWaleConfigData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    platform_name: 'IVRWale',
    api_token: '',
    did_number: '',
    virtual_number: '',
    status: 'Active',
    webhook_secret: ''
  });

  useEffect(() => {
    if (user?.id) {
      loadConfig();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const generateWebhookSecret = () => {
    const randomHex = Array.from({ length: 32 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
    return `iw_${randomHex}`;
  };

  const loadConfig = async () => {
    try {
      setLoading(true);
      setError(null);
      const organizationId = user?.id;
      if (!organizationId) {
        setLoading(false);
        return;
      }

      const { data, error: fetchError } = await supabase
        .from('calling_platforms')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('provider', 'ivrwale')
        .maybeSingle();

      if (fetchError && fetchError.code !== 'PGRST116') {
        if (fetchError.code === 'PGRST205') {
          setError('Database table not found. Please run the migration to create the calling_platforms table.');
        } else {
          throw fetchError;
        }
        return;
      }

      if (data) {
        setConfig(data);
        setFormData({
          platform_name: data.platform_name || 'IVRWale',
          api_token: data.api_token || '',
          did_number: data.did_number || '',
          virtual_number: data.virtual_number || '',
          status: data.status || 'Active',
          webhook_secret: data.webhook_secret || ''
        });
      } else {
        // Generate new secret for initial setup
        setFormData(prev => ({
          ...prev,
          webhook_secret: generateWebhookSecret()
        }));
      }
    } catch (err) {
      console.error('Error loading IVRWale config:', err);
      setError('Failed to load IVRWale configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      if (!formData.platform_name.trim()) {
        setError('Platform Name is required');
        return;
      }
      if (!formData.api_token.trim()) {
        setError('API Token is required');
        return;
      }
      if (!formData.did_number.trim()) {
        setError('DID Number is required');
        return;
      }

      const organizationId = user?.id;
      if (!organizationId) {
        setError('Organization ID is required');
        return;
      }

      const currentSecret = formData.api_token.trim();
      const generatedWebhookUrl = `${API_BASE_URL}/api/ivrwale/webhook?token=${currentSecret}`;

      const platformData = {
        organization_id: organizationId,
        platform_name: formData.platform_name.trim(),
        provider: 'ivrwale',
        api_token: currentSecret,
        did_number: formData.did_number.trim(),
        virtual_number: formData.virtual_number.trim(),
        webhook_url: generatedWebhookUrl,
        webhook_secret: currentSecret,
        status: formData.status,
        updated_at: new Date().toISOString()
      };

      if (config?.id) {
        const { error: updateError } = await supabase
          .from('calling_platforms')
          .update(platformData)
          .eq('id', config.id);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from('calling_platforms')
          .insert({
            ...platformData,
            created_at: new Date().toISOString()
          });

        if (insertError) throw insertError;
      }

      setSuccess('IVRWale configuration saved successfully!');
      await Swal.fire({
        title: 'Saved!',
        text: 'IVRWale integration credentials saved successfully.',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
      await loadConfig();
    } catch (err) {
      console.error('Error saving IVRWale config:', err);
      setError(err instanceof Error ? err.message : 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    try {
      setSyncing(true);
      setError(null);
      setSuccess(null);

      const organizationId = user?.id;
      if (!organizationId) {
        setError('Organization ID is required');
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/ivrwale/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': organizationId,
          'x-user-id': organizationId
        },
        body: JSON.stringify({ organizationId })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Sync failed');
      }

      setSuccess('Call logs synchronized successfully!');
      await Swal.fire({
        title: 'Synced!',
        text: 'Call logs downloaded successfully from IVRWale API.',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
      
      await loadConfig();
    } catch (err) {
      console.error('Error syncing call logs:', err);
      setError(err instanceof Error ? err.message : 'Failed to sync call logs');
    } finally {
      setSyncing(false);
    }
  };

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-6"></div>
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="space-y-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i}>
                  <div className="h-4 bg-neutral-200 rounded w-1/4 mb-2"></div>
                  <div className="h-10 bg-neutral-200 rounded"></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl relative">
      <div className="mb-8">
        <div className="flex items-center mb-6">
          <button
            onClick={() => navigate('/organization/integrations/calling')}
            className="mr-4 p-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
          >
            <i className="fas fa-arrow-left text-xl"></i>
          </button>
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-phone-alt text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">IVRWale Integration</h1>
              <p className="text-neutral-600 text-lg">
                Configure DID routing and call logs mapping for IVRWale
              </p>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-error/10 border border-error/20 rounded-lg">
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
                className="text-error hover:text-error-dark cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
          </div>
        </div>
      )}

      {success && (
        <div className="mb-6 p-4 bg-success/10 border border-success/20 rounded-lg">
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
                className="text-success hover:text-success-dark cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-2">
            <i className="fas fa-cog w-5 h-5 mr-2 text-neutral-600"></i>
            IVRWale Configuration
          </h2>
          <p className="text-neutral-600">
            Set up credentials to auto-log incoming calls against CRM leads.
          </p>
        </div>

        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-2">
                Platform Name *
              </label>
              <input
                type="text"
                value={formData.platform_name}
                onChange={(e) => handleInputChange('platform_name', e.target.value)}
                className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                placeholder="e.g. IVRWale Inbound"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-2">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => handleInputChange('status', e.target.value)}
                className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary bg-white transition-colors duration-200"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              API Token / Key *
            </label>
            <input
              type="password"
              value={formData.api_token}
              onChange={(e) => handleInputChange('api_token', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your IVRWale API Token"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Required for fetching missed calls history and validating API connection.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-2">
                DID / Company Number *
              </label>
              <input
                type="text"
                value={formData.did_number}
                onChange={(e) => handleInputChange('did_number', e.target.value)}
                className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                placeholder="e.g. +91XXXXXXXXXX"
              />
              <p className="text-xs text-neutral-500 mt-1">
                The company landing number calls are forwarded to.
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-2">
                Virtual / Pilot Number (Optional)
              </label>
              <input
                type="text"
                value={formData.virtual_number}
                onChange={(e) => handleInputChange('virtual_number', e.target.value)}
                className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                placeholder="e.g. +91XXXXXXXXXX"
              />
              <p className="text-xs text-neutral-500 mt-1">
                Alternate caller pilot ID if configured.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between mt-8 pt-6 border-t border-neutral-200">
          <div className="flex space-x-4">
            <button
              onClick={handleSave}
              disabled={saving}
              className="bg-primary text-white py-3 px-6 rounded-lg font-semibold hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200 cursor-pointer"
            >
              {saving ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Saving...
                </>
              ) : (
                <>
                  <i className="fas fa-save mr-2"></i>
                  Save Configuration
                </>
              )}
            </button>

            {config?.id && (
              <button
                onClick={handleSync}
                disabled={syncing}
                className="bg-success text-white py-3 px-6 rounded-lg font-semibold hover:bg-success-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200 cursor-pointer"
              >
                {syncing ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Syncing...
                  </>
                ) : (
                  <>
                    <i className="fas fa-sync mr-2"></i>
                    Sync Call Logs
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="bg-info/5 border border-info/20 rounded-lg p-6">
        <div className="flex items-start">
          <div className="flex-shrink-0">
            <i className="fas fa-info-circle text-info text-xl"></i>
          </div>
          <div className="ml-3 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-info-dark mb-1">Webhook Setup Guide</h3>
              <p className="text-sm text-neutral-600">
                To log incoming calls instantly, configure the following endpoint inside your IVRWale account panel.
              </p>
            </div>

            <div>
              <p className="font-semibold text-sm text-neutral-800 mb-1">Webhook Secret Token (Secure Header/Query Param):</p>
              <code className="bg-white px-3 py-2 rounded text-xs select-all border font-mono block max-w-lg overflow-x-auto text-primary">
                {formData.api_token || formData.webhook_secret || 'YOUR_API_TOKEN'}
              </code>
            </div>

            <div>
              <p className="font-semibold text-sm text-neutral-800 mb-1">Target Webhook URL:</p>
              <code className="bg-white px-3 py-2 rounded text-xs select-all border font-mono block max-w-lg overflow-x-auto text-primary">
                {API_BASE_URL}/api/ivrwale/webhook?token={formData.api_token || formData.webhook_secret || 'YOUR_API_TOKEN'}
              </code>
              <p className="text-xs text-neutral-500 mt-2">
                Production Webhook URL: <code className="bg-neutral-100 px-1 rounded">{PRODUCTION_API_BASE_URL}/api/ivrwale/webhook?token={formData.api_token || formData.webhook_secret || 'YOUR_API_TOKEN'}</code>
              </p>
            </div>

            <p className="text-sm text-neutral-600">
              <strong>Features supported:</strong> Automated inbound call logging, match incoming caller phone against active leads, auto-assign missed calls, and record logs mapping.
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              💡 <strong>Tip:</strong> The server automatically accepts both the correct URL path ending in <code>/webhook</code> and the common dashboard typo ending in <code>/webhcok</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

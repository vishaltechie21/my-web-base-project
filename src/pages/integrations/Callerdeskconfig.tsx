import { useState, useEffect } from 'react';
import { API_BASE_URL, PRODUCTION_API_BASE_URL } from '../../api';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { callerdeskAPI } from '../../lib/callerdesk-api';

interface CallerDeskConfig {
  id?: string;
  organization_id: string;
  api_key: string;
  api_secret: string;
  integration_key: string;
  login_id?: string;
  account_id: string;
  phone_number: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export default function CallerDeskConfig() {
  const { data: user, loading: profileLoading } = useProfile();
  const [config, setConfig] = useState<CallerDeskConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [organizationToken, setOrganizationToken] = useState<string | null>(null);

  const [showTestCallModal, setShowTestCallModal] = useState(false);
  const [testAgentNumber, setTestAgentNumber] = useState('');
  const [testCustomerNumber, setTestCustomerNumber] = useState('');
  const [testCallLoading, setTestCallLoading] = useState(false);

  // Form state - Pre-filled with default CallerDesk credentials
  const [formData, setFormData] = useState({
    api_key: '52ab3d40e2815e6bcc4f37eb276aba7c', // Auth Code
    api_secret: '0db373f44326c79b34a7ca25d6d6129d',
    integration_key: 'max_mugcj40q',
    login_id: '0',
    account_id: '',
    phone_number: '',
    is_active: true
  });

  useEffect(() => {
    if (user?.id) {
      loadConfig();
      loadOrganizationToken();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const setCustomToken = async (token: string) => {
    if (!user?.id) return;

    try {
      if (!token || token.trim() === '') {
        setError('Token cannot be empty');
        return;
      }

      // Update the organization with custom token
      const { error } = await supabase
        .from('users')
        .update({ organization_token: token.trim() })
        .eq('id', user.id);

      if (error) {
        console.error('Error setting token:', error);
        setError(error.message || 'Failed to set token. Token may already be in use.');
        return;
      }

      setOrganizationToken(token.trim());
      setSuccess('Token set successfully!');
      setTimeout(() => setSuccess(null), 3000);
      console.log('✅ Organization token set:', token);
    } catch (err) {
      console.error('Error setting organization token:', err);
      setError('Failed to set token');
    }
  };

  const generateOrganizationToken = async () => {
    if (!user?.id || !user?.name) return;

    try {
      // Generate a unique token
      const tokenPrefix = user.name.toLowerCase().replace(/[^a-z0-9]/g, '').substring(0, 3);
      const randomSuffix = Math.random().toString(36).substring(2, 10);
      const newToken = `${tokenPrefix}_${randomSuffix}`;

      // Update the organization with new token
      const { error } = await supabase
        .from('users')
        .update({ organization_token: newToken })
        .eq('id', user.id);

      if (error) {
        console.error('Error generating token:', error);
        setError('Failed to generate token');
        return;
      }

      setOrganizationToken(newToken);
      setSuccess('Token generated successfully!');
      setTimeout(() => setSuccess(null), 3000);
      console.log('✅ Organization token generated:', newToken);
    } catch (err) {
      console.error('Error generating organization token:', err);
      setError('Failed to generate token');
    }
  };

  const loadOrganizationToken = async () => {
    if (!user?.id) return;

    try {
      // Get current organization token
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('organization_token')
        .eq('id', user.id)
        .single();

      if (userError) {
        console.error('Error loading organization token:', userError);
        return;
      }

      if (userData?.organization_token) {
        setOrganizationToken(userData.organization_token);
      } else {
        // Set the provided token if it doesn't exist
        const defaultToken = '249785e1feb2e24ce12d58d46cb63a608dda';
        await setCustomToken(defaultToken);
      }
    } catch (err) {
      console.error('Error in loadOrganizationToken:', err);
    }
  };

  const loadConfig = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('organization_tata_tele_config')
        .select('*')
        .eq('organization_id', user?.id)
        .eq('calling_platform', 'callerdesk')
        .maybeSingle(); // Use maybeSingle() to handle both no rows and table doesn't exist

      // Handle table doesn't exist error (PGRST205) - migration not run yet
      if (error && error.code === 'PGRST205') {
        console.warn('CallerDesk config table does not exist. Please run the migration: 040_add_callerdesk_support.sql');
        setError('Database table not found. Please run the migration to create the CallerDesk configuration table.');
        return;
      }

      // Handle no rows found (PGRST116) - this is normal, just means no config exists yet
      if (error && error.code !== 'PGRST116') {
        throw error;
      }

      if (data) {
        setConfig({
          id: data.id,
          organization_id: data.organization_id,
          api_key: data.smartflo_api_key,
          api_secret: data.smartflo_api_secret,
          integration_key: data.integration_key,
          login_id: data.login_id,
          account_id: data.smartflo_account_id,
          phone_number: data.smartflo_phone_number,
          is_active: data.is_active,
          created_at: data.created_at,
          updated_at: data.updated_at
        });
        setFormData({
          api_key: data.smartflo_api_key || '52ab3d40e2815e6bcc4f37eb276aba7c',
          api_secret: data.smartflo_api_secret || '0db373f44326c79b34a7ca25d6d6129d',
          integration_key: data.integration_key || 'max_mugcj40q',
          login_id: data.login_id || '0',
          account_id: data.smartflo_account_id || '',
          phone_number: data.smartflo_phone_number || '',
          is_active: data.is_active
        });
      } else {
        // If no config exists, keep the pre-filled default values
        console.log('No existing config, using default CallerDesk credentials');
      }
    } catch (err) {
      console.error('Error loading CallerDesk config:', err);
      setError('Failed to load CallerDesk configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      // Validate required fields
      if (!formData.api_key || !formData.api_secret ||
        !formData.integration_key || !formData.account_id || !formData.phone_number) {
        setError('Please fill in all required fields');
        return;
      }

      // Map CallerDesk fields to unified table fields
      const configData = {
        organization_id: user?.id,
        calling_platform: 'callerdesk',
        smartflo_api_key: formData.api_key, // Map api_key to smartflo_api_key
        smartflo_api_secret: formData.api_secret, // Map api_secret to smartflo_api_secret
        smartflo_account_id: formData.account_id, // Map account_id to smartflo_account_id
        smartflo_phone_number: formData.phone_number, // Map phone_number to smartflo_phone_number
        integration_key: formData.integration_key,
        login_id: formData.login_id || null,
        is_active: formData.is_active,
        updated_at: new Date().toISOString()
      };

      if (config) {
        // Update existing config (ensure we only update CallerDesk configs)
        const { error } = await supabase
          .from('organization_tata_tele_config')
          .update(configData)
          .eq('id', config.id)
          .eq('calling_platform', 'callerdesk');

        if (error) {
          console.error('❌ Error updating CallerDesk config:', error);
          throw error;
        }
        console.log('✅ CallerDesk config updated successfully');
      } else {
        // Create new config (calling_platform is already set in configData)
        const { error } = await supabase
          .from('organization_tata_tele_config')
          .insert(configData);

        if (error) {
          console.error('❌ Error inserting CallerDesk config:', error);
          console.error('   Config data:', configData);
          throw error;
        }
        console.log('✅ CallerDesk config created successfully');
      }

      setSuccess('CallerDesk configuration saved successfully!');
      await loadConfig();
    } catch (err) {
      console.error('Error saving CallerDesk config:', err);
      setError('Failed to save CallerDesk configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = () => {
    setError(null);
    setSuccess(null);
    setShowTestCallModal(true);
  };

  const handleInitiateTestCall = async () => {
    if (!testAgentNumber || !testCustomerNumber) {
      setError('Please enter both Agent Number and Customer Number');
      return;
    }

    try {
      setTestCallLoading(true);
      setError(null);

      const result = await callerdeskAPI.initiateCall({
        organizationToken: user?.organization_token || '',
        phoneNumber: testCustomerNumber,
        customerNumber: testCustomerNumber,
        agentNumber: testAgentNumber,
        agentId: user?.id || 'test-agent',
        apiKey: formData.api_key,
        accountPhoneNumber: formData.phone_number
      });

      if (result.success) {
        setSuccess(`Call initiated! Call ID: ${result.callId}`);
        setShowTestCallModal(false);
      } else {
        setError(`Call failed: ${result.message}`);
      }
    } catch (err) {
      console.error('Error initiating test call:', err);
      setError('Failed to initiate test call');
    } finally {
      setTestCallLoading(false);
    }
  }

  const handleInputChange = (field: keyof typeof formData, value: string | boolean) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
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
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-6">
          <button
            onClick={() => window.history.back()}
            className="mr-4 p-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors duration-200"
          >
            <i className="fas fa-arrow-left text-xl"></i>
          </button>
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-headset text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">CallerDesk Configuration</h1>
              <p className="text-neutral-600 text-lg">
                Configure your CallerDesk integration for call management
              </p>
            </div>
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
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-2">
            <i className="fas fa-headset w-5 h-5 mr-2 text-neutral-600"></i>
            CallerDesk Settings
          </h2>
          <p className="text-neutral-600">
            Enter your CallerDesk credentials to enable call management features.
          </p>
        </div>

        <div className="space-y-6">
          {/* API Key */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-key text-primary mr-2"></i>
              API Key *
            </label>
            <input
              type="text"
              value={formData.api_key}
              onChange={(e) => handleInputChange('api_key', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your CallerDesk API Key"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Your API key from CallerDesk dashboard
            </p>
          </div>

          {/* API Secret */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-lock text-primary mr-2"></i>
              API Secret *
            </label>
            <input
              type="password"
              value={formData.api_secret}
              onChange={(e) => handleInputChange('api_secret', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your CallerDesk API Secret"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Your API secret from CallerDesk dashboard
            </p>
          </div>

          {/* Integration Key */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-link text-primary mr-2"></i>
              Integration Key *
            </label>
            <input
              type="text"
              value={formData.integration_key}
              onChange={(e) => handleInputChange('integration_key', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your CallerDesk Integration Key"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Your Integration Key from CallerDesk API Key page
            </p>
          </div>

          {/* Login ID */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-user text-primary mr-2"></i>
              Login ID
            </label>
            <input
              type="text"
              value={formData.login_id}
              onChange={(e) => handleInputChange('login_id', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your CallerDesk Login ID (optional)"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Your Login ID from CallerDesk API Key page (usually 0)
            </p>
          </div>

          {/* Account ID */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-id-card text-primary mr-2"></i>
              Account ID *
            </label>
            <input
              type="text"
              value={formData.account_id}
              onChange={(e) => handleInputChange('account_id', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your CallerDesk Account ID"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Your account identifier from CallerDesk
            </p>
          </div>

          {/* Phone Number */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-phone text-primary mr-2"></i>
              Phone Number *
            </label>
            <input
              type="text"
              value={formData.phone_number}
              onChange={(e) => handleInputChange('phone_number', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your CallerDesk phone number"
            />
            <p className="text-xs text-neutral-500 mt-1">
              The phone number assigned to your CallerDesk account
            </p>
          </div>

          {/* Active Status */}
          <div>
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={formData.is_active}
                onChange={(e) => handleInputChange('is_active', e.target.checked)}
                className="w-4 h-4 text-primary bg-neutral-100 border-neutral-300 rounded focus:ring-primary focus:ring-2"
              />
              <span className="ml-3 text-sm font-semibold text-neutral-700">
                <i className="fas fa-toggle-on text-primary mr-2"></i>
                Enable CallerDesk Integration
              </span>
            </label>
            <p className="text-xs text-neutral-500 mt-1 ml-7">
              Enable or disable CallerDesk call management features
            </p>
          </div>
        </div>

        {/* Action Buttons */}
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

            <button
              onClick={handleTestConnection}
              disabled={!formData.api_key || !formData.api_secret || !formData.integration_key}
              className="bg-info text-white py-3 px-6 rounded-lg font-semibold hover:bg-info-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200 cursor-pointer"
            >
              <i className="fas fa-plug mr-2"></i>
              Test Connection
            </button>
          </div>

          {config && (
            <div className="text-sm text-neutral-500">
              <i className="fas fa-clock mr-1"></i>
              Last updated: {new Date(config.updated_at || config.created_at || '').toLocaleDateString()}
            </div>
          )}
        </div>
      </div>

      {/* Integration Information */}
      <div className="mt-8 bg-info-light border border-info-light rounded-lg p-6">
        <div className="flex items-start">
          <div className="flex-shrink-0">
            <i className="fas fa-info-circle text-info text-xl"></i>
          </div>
          <div className="ml-3">
            <h3 className="text-lg font-semibold text-info-dark mb-2">Integration Information</h3>
            <div className="space-y-4 text-sm text-info">
              {/* Organization Token */}
              <div>
                <p className="font-semibold mb-1">Organization Token:</p>
                <div className="flex items-center gap-2">
                  <code className="bg-white px-3 py-2 rounded text-xs flex-1 break-all">
                    {organizationToken || user?.organization_token || 'Not generated'}
                  </code>
                  {!organizationToken && !user?.organization_token ? (
                    <button
                      onClick={generateOrganizationToken}
                      className="bg-primary text-white px-3 py-2 rounded text-xs hover:bg-primary-dark transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      <i className="fas fa-key"></i>
                      Generate
                    </button>
                  ) : (
                    <button
                      onClick={async () => {
                        const token = organizationToken || user?.organization_token || '';
                        try {
                          await navigator.clipboard.writeText(token);
                          setSuccess('Token copied to clipboard!');
                          setTimeout(() => setSuccess(null), 3000);
                        } catch (_err) {
                          setError('Failed to copy token');
                        }
                      }}
                      className="bg-primary text-white px-3 py-2 rounded text-xs hover:bg-primary-dark transition-colors cursor-pointer"
                      title="Copy Token"
                    >
                      <i className="fas fa-copy"></i>
                    </button>
                  )}
                </div>
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={() => setCustomToken('249785e1feb2e24ce12d58d46cb63a608dda')}
                    className="text-xs bg-primary text-white px-3 py-1.5 rounded hover:bg-primary-dark transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <i className="fas fa-key"></i>
                    Set Token: 249785e1feb2e24ce12d58d46cb63a608dda
                  </button>
                  <button
                    onClick={() => {
                      const customToken = prompt('Enter your organization token:', organizationToken || user?.organization_token || '249785e1feb2e24ce12d58d46cb63a608dda');
                      if (customToken && customToken.trim()) {
                        setCustomToken(customToken.trim());
                      }
                    }}
                    className="text-xs text-primary hover:underline flex items-center gap-1 px-2"
                  >
                    <i className="fas fa-edit"></i>
                    Set Custom
                  </button>
                </div>
              </div>

              {/* Webhook URL with Integration Key (Recommended for CallerDesk) */}
              <div>
                <p className="font-semibold mb-1 flex items-center gap-2">
                  Webhook URL (Integration Key - Recommended):
                  <span className="text-xs bg-success/20 text-success px-2 py-0.5 rounded">Secure</span>
                </p>
                <div className="flex items-center gap-2">
                  <code className="bg-white px-3 py-2 rounded text-xs flex-1 break-all">
                    {API_BASE_URL}/api/callerdesk/webhook/{formData.integration_key || 'YOUR_INTEGRATION_KEY'}
                  </code>
                  <button
                    onClick={async () => {
                      const webhookUrl = `${API_BASE_URL}/api/callerdesk/webhook/${formData.integration_key || ''}`;
                      try {
                        await navigator.clipboard.writeText(webhookUrl);
                        setSuccess('Webhook URL copied to clipboard!');
                        setTimeout(() => setSuccess(null), 3000);
                      } catch (_err) {
                        setError('Failed to copy webhook URL');
                      }
                    }}
                    disabled={!formData.integration_key}
                    className="bg-primary text-white px-3 py-2 rounded text-xs hover:bg-primary-dark transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Copy Webhook URL"
                  >
                    <i className="fas fa-copy"></i>
                    Copy
                  </button>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Use this URL in your CallerDesk dashboard webhook settings. Production URL: <code className="bg-gray-100 px-1 rounded">{PRODUCTION_API_BASE_URL}/api/callerdesk/webhook/{formData.integration_key || 'YOUR_INTEGRATION_KEY'}</code>
                </p>
              </div>

              {/* Webhook URL with Token (Alternative) */}
              <div>
                <p className="font-semibold mb-1 flex items-center gap-2">
                  Webhook URL (Organization Token - Alternative):
                  <span className="text-xs bg-info/20 text-info px-2 py-0.5 rounded">Alternative</span>
                </p>
                <div className="flex items-center gap-2">
                  <code className="bg-white px-3 py-2 rounded text-xs flex-1 break-all">
                    {API_BASE_URL}/webhook/callerdesk/{organizationToken || user?.organization_token || 'YOUR_TOKEN'}
                  </code>
                  <button
                    onClick={async () => {
                      const webhookUrl = `${API_BASE_URL}/webhook/callerdesk/${organizationToken || user?.organization_token || ''}`;
                      try {
                        await navigator.clipboard.writeText(webhookUrl);
                        setSuccess('Webhook URL copied to clipboard!');
                        setTimeout(() => setSuccess(null), 3000);
                      } catch (_err) {
                        setError('Failed to copy webhook URL');
                      }
                    }}
                    disabled={!organizationToken && !user?.organization_token}
                    className="bg-primary text-white px-3 py-2 rounded text-xs hover:bg-primary-dark transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Copy Webhook URL"
                  >
                    <i className="fas fa-copy"></i>
                    Copy
                  </button>
                </div>
              </div>

              {/* Webhook URL Simple (Fallback) */}
              <div>
                <p className="font-semibold mb-1 flex items-center gap-2">
                  Webhook URL (Simple - Works Now):
                  <span className="text-xs bg-warning/20 text-warning px-2 py-0.5 rounded">Fallback</span>
                </p>
                <div className="flex items-center gap-2">
                  <code className="bg-white px-3 py-2 rounded text-xs flex-1 break-all">
                    {API_BASE_URL}/webhooks/callerdes
                  </code>
                  <button
                    onClick={async () => {
                      const webhookUrl = `${API_BASE_URL}/webhooks/callerdes`;
                      try {
                        await navigator.clipboard.writeText(webhookUrl);
                        setSuccess('Webhook URL copied to clipboard!');
                        setTimeout(() => setSuccess(null), 3000);
                      } catch (_err) {
                        setError('Failed to copy webhook URL');
                      }
                    }}
                    className="bg-primary text-white px-3 py-2 rounded text-xs hover:bg-primary-dark transition-colors cursor-pointer flex items-center gap-1"
                    title="Copy Webhook URL"
                  >
                    <i className="fas fa-copy"></i>
                    Copy
                  </button>
                </div>
                <p className="text-xs text-neutral-500 mt-1">This URL works without token (uses phone number matching)</p>
              </div>

              <p className="mt-2"><strong>Features:</strong> Inbound call routing, outbound calling, call logging, agent availability management</p>
            </div>
          </div>
        </div>
      </div>

      {/* Test Call Modal */}
      {showTestCallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 relative">
            <button
              onClick={() => setShowTestCallModal(false)}
              className="absolute top-4 right-4 text-neutral-400 hover:text-neutral-600"
            >
              <i className="fas fa-times text-xl"></i>
            </button>

            <h3 className="text-xl font-bold text-neutral-900 mb-4">
              <i className="fas fa-phone-volume text-primary mr-2"></i>
              Test Verification Call
            </h3>
            <p className="text-neutral-600 mb-6 text-sm">
              Enter numbers to initiate a test call. The "Agent Number" will be called first, followed by the "Customer Number".
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  Agent Number (Source)
                </label>
                <input
                  type="text"
                  value={testAgentNumber}
                  onChange={(e) => setTestAgentNumber(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-1">
                  Customer Number (Destination)
                </label>
                <input
                  type="text"
                  value={testCustomerNumber}
                  onChange={(e) => setTestCustomerNumber(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  onClick={() => setShowTestCallModal(false)}
                  className="flex-1 py-3 px-4 bg-neutral-100 text-neutral-700 font-semibold rounded-lg hover:bg-neutral-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleInitiateTestCall}
                  disabled={testCallLoading || !testAgentNumber || !testCustomerNumber}
                  className="flex-1 py-3 px-4 bg-primary text-white font-semibold rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
                >
                  {testCallLoading ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Calling...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-phone mr-2"></i>
                      Call Now
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


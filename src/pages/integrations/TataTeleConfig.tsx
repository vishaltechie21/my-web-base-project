import { useState, useEffect } from 'react';
import { API_BASE_URL } from '../../api';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { tataTeleAPI } from '../../lib/tata-tele-api';
import PasswordInput from '../../components/PasswordInput';

interface TataTeleConfig {
  id?: string;
  organization_id: string;
  smartflo_api_key: string;
  smartflo_api_secret: string;
  smartflo_account_id: string;
  smartflo_phone_number: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export default function TataTeleConfig() {
  const { data: user, loading: profileLoading } = useProfile();
  const [config, setConfig] = useState<TataTeleConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    smartflo_api_key: '',
    smartflo_api_secret: '',
    smartflo_account_id: '',
    smartflo_phone_number: '',
    is_active: true
  });

  useEffect(() => {
    if (user?.id) {
      loadConfig();
    }
  }, [user?.id]);

  const loadConfig = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('organization_tata_tele_config')
        .select('*')
        .eq('organization_id', user?.id)
        .eq('calling_platform', 'tata_tele')
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        throw error;
      }

      if (data) {
        setConfig(data);
        setFormData({
          smartflo_api_key: data.smartflo_api_key,
          smartflo_api_secret: data.smartflo_api_secret,
          smartflo_account_id: data.smartflo_account_id,
          smartflo_phone_number: data.smartflo_phone_number,
          is_active: data.is_active
        });
      }
    } catch (err) {
      console.error('Error loading Tata Tele config:', err);
      setError('Failed to load Tata Tele configuration');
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
      if (!formData.smartflo_api_key || !formData.smartflo_api_secret ||
        !formData.smartflo_account_id || !formData.smartflo_phone_number) {
        setError('Please fill in all required fields');
        return;
      }

      const configData = {
        organization_id: user?.id,
        calling_platform: 'tata_tele',
        smartflo_api_key: formData.smartflo_api_key,
        smartflo_api_secret: formData.smartflo_api_secret,
        smartflo_account_id: formData.smartflo_account_id,
        smartflo_phone_number: formData.smartflo_phone_number,
        is_active: formData.is_active,
        updated_at: new Date().toISOString()
      };

      if (config) {
        // Update existing config (ensure we only update Tata Tele configs)
        const { error } = await supabase
          .from('organization_tata_tele_config')
          .update(configData)
          .eq('id', config.id)
          .eq('calling_platform', 'tata_tele');

        if (error) throw error;
      } else {
        // Create new config (calling_platform is already set in configData)
        const { error } = await supabase
          .from('organization_tata_tele_config')
          .insert(configData);

        if (error) throw error;
      }

      setSuccess('Tata Tele configuration saved successfully!');
      await loadConfig();
    } catch (err) {
      console.error('Error saving Tata Tele config:', err);
      setError('Failed to save Tata Tele configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    try {
      setError(null);
      setSuccess(null);

      if (!user?.organization_token) {
        setError('Organization token not found');
        return;
      }

      // Test the API credentials by calling Tata Tele
      const result = await tataTeleAPI.testConnection({
        organizationToken: user.organization_token,
        apiKey: formData.smartflo_api_key,
        apiSecret: formData.smartflo_api_secret,
        accountId: formData.smartflo_account_id,
        phoneNumber: formData.smartflo_phone_number
      });

      if (result.success) {
        setSuccess('Tata Tele connection test successful!');
      } else {
        setError(result.message || 'Connection test failed');
      }
    } catch (err) {
      console.error('Error testing Tata Tele connection:', err);
      setError('Failed to test Tata Tele connection');
    }
  };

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
    <div className="mx-auto w-full max-w-7xl">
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
              <i className="fas fa-phone text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Tata Tele Configuration</h1>
              <p className="text-neutral-600 text-lg">
                Configure your Tata Tele Smartflo integration for call management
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
            <i className="fas fa-phone w-5 h-5 mr-2 text-neutral-600"></i>
            Tata Tele Smartflo Settings
          </h2>
          <p className="text-neutral-600">
            Enter your Tata Tele Smartflo credentials to enable call management features.
          </p>
        </div>

        <div className="space-y-6">
          {/* API Key */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-key text-primary mr-2"></i>
              Smartflo API Key *
            </label>
            <input
              type="text"
              value={formData.smartflo_api_key}
              onChange={(e) => handleInputChange('smartflo_api_key', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your Smartflo API Key"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Your API key from Tata Tele Smartflo dashboard
            </p>
          </div>

          {/* API Secret */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-lock text-primary mr-2"></i>
              Smartflo API Secret *
            </label>
            <PasswordInput
              value={formData.smartflo_api_secret}
              onChange={(e) => handleInputChange('smartflo_api_secret', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your Smartflo API Secret"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Your API secret from Tata Tele Smartflo dashboard
            </p>
          </div>

          {/* Account ID */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-id-card text-primary mr-2"></i>
              Smartflo Account ID *
            </label>
            <input
              type="text"
              value={formData.smartflo_account_id}
              onChange={(e) => handleInputChange('smartflo_account_id', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your Smartflo Account ID"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Your account identifier from Tata Tele Smartflo
            </p>
          </div>

          {/* Phone Number */}
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-2">
              <i className="fas fa-phone text-primary mr-2"></i>
              Smartflo Phone Number *
            </label>
            <input
              type="text"
              value={formData.smartflo_phone_number}
              onChange={(e) => handleInputChange('smartflo_phone_number', e.target.value)}
              className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
              placeholder="Enter your Smartflo phone number"
            />
            <p className="text-xs text-neutral-500 mt-1">
              The phone number assigned to your Tata Tele Smartflo account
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
                Enable Tata Tele Integration
              </span>
            </label>
            <p className="text-xs text-neutral-500 mt-1 ml-7">
              Enable or disable Tata Tele call management features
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

            {/* <button
              onClick={handleTestConnection}
              disabled={!formData.smartflo_api_key || !formData.smartflo_api_secret}
              className="bg-info text-white py-3 px-6 rounded-lg font-semibold hover:bg-info-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200 cursor-pointer"
            >
              <i className="fas fa-plug mr-2"></i>
              Test Connection
            </button> */}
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
            <div className="space-y-2 text-sm text-info">
              <p><strong>Webhook URL:</strong> <code className="bg-white px-2 py-1 rounded text-xs">{API_BASE_URL}/webhook/tata-tele/{user?.organization_token}</code></p>
              <p><strong>API Dialplan URL:</strong> <code className="bg-white px-2 py-1 rounded text-xs">{API_BASE_URL}/webhook/tata-tele/{user?.organization_token}</code></p>
              <p><strong>Features:</strong> Inbound call routing, outbound calling, call logging, agent availability management</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

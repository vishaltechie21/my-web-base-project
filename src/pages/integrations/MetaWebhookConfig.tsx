import { useState, useEffect, useCallback } from 'react';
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
  const [configs, setConfigs] = useState<MetaWebhookConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingConfig, setEditingConfig] = useState<MetaWebhookConfig | null>(null);

  // Form state - all 4 required fields
  const [formData, setFormData] = useState({
    app_id: '',
    app_secret: '',
    page_id: '',
    page_token: ''
  });

  // Load existing configs
  const loadConfigs = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('meta_webhook_config')
        .select('*')
        .eq('organization_id', user?.organization_id || user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setConfigs(data || []);
    } catch (err) {
      console.error('Error loading Meta webhook configs:', err);
      setError('Failed to load Meta webhook configurations');
    } finally {
      setLoading(false);
    }
  }, [user?.organization_id, user?.id]);

  // Save configuration
  const handleSave = async () => {
    // Validate required fields
    if (!formData.app_id || !formData.app_secret || !formData.page_id || !formData.page_token) {
      setError('Please fill in all required fields');
      return;
    }

    // Validate user has organization_id
    const organizationId = user?.organization_id || user?.id;
    if (!organizationId) {
      setError('User organization ID is missing. Please contact support.');
      return;
    }

    const configData = {
      organization_id: organizationId,
      app_id: formData.app_id,
      app_secret: formData.app_secret,
      page_id: formData.page_id,
      page_token: formData.page_token,
      updated_at: new Date().toISOString()
    };

    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      if (editingConfig) {
        // Update existing config
        const { error } = await supabase
          .from('meta_webhook_config')
          .update(configData)
          .eq('id', editingConfig.id);

        if (error) throw error;
        setSuccess('Meta webhook configuration updated successfully!');
      } else {
        // Create new config
        const { error } = await supabase
          .from('meta_webhook_config')
          .insert(configData);

        if (error) throw error;
        setSuccess('Meta webhook configuration created successfully!');
      }

      // Reset form and reload configs
      setFormData({ app_id: '', app_secret: '', page_id: '', page_token: '' });
      setShowAddForm(false);
      setEditingConfig(null);
      await loadConfigs();
    } catch (err) {
      console.error('Error saving Meta webhook config:', err);
      console.error('User data:', { 
        userId: user?.id, 
        organizationId: user?.organization_id, 
        role: user?.role 
      });
      console.error('Config data:', configData);
      setError(`Failed to save Meta webhook configuration: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  // Edit configuration
  const handleEditConfig = (config: MetaWebhookConfig) => {
    setEditingConfig(config);
    setFormData({
      app_id: config.app_id,
      app_secret: config.app_secret,
      page_id: config.page_id,
      page_token: config.page_token
    });
    setShowAddForm(true);
  };

  // Delete configuration
  const handleDeleteConfig = async (configId: string) => {
    if (!confirm('Are you sure you want to delete this Meta Webhook configuration? This action cannot be undone.')) {
      return;
    }

    try {
      const { error } = await supabase
        .from('meta_webhook_config')
        .delete()
        .eq('id', configId);

      if (error) throw error;

      setSuccess('Meta webhook configuration deleted successfully!');
      await loadConfigs();
    } catch (err) {
      console.error('Error deleting Meta webhook config:', err);
      setError('Failed to delete Meta webhook configuration');
    }
  };

  // Cancel form
  const handleCancel = () => {
    setFormData({ app_id: '', app_secret: '', page_id: '', page_token: '' });
    setShowAddForm(false);
    setEditingConfig(null);
    setError(null);
    setSuccess(null);
  };

  // Test connection
  const handleTestConnection = async () => {
    try {
      setError(null);
      
      // Validate all fields before testing
      if (!formData.app_id || !formData.app_secret || !formData.page_id || !formData.page_token) {
        setError('Please fill in all required fields before testing connection');
        return;
      }
      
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
      loadConfigs();
    }
  }, [user?.id, loadConfigs]);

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
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fab fa-meta text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Meta Webhook Configuration</h1>
              <p className="text-neutral-600 text-lg">
                Manage multiple Meta Ads integration accounts for your organization
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowAddForm(true)}
            className="bg-primary text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-dark flex items-center transition-colors duration-200"
          >
            <i className="fas fa-plus mr-2"></i>
            Add Account
          </button>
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
                className="text-error hover:text-error-dark cursor-pointer"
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
                className="text-success hover:text-success-dark cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Existing Configurations */}
      {configs.length > 0 && (
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-neutral-800 mb-6">Your Meta Webhook Accounts</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {configs.map((config) => (
              <div key={config.id} className="bg-white p-6 rounded-lg shadow-lg border hover:shadow-xl transition-all duration-300">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center">
                    <div className="w-10 h-10 bg-gradient-primary rounded-lg flex items-center justify-center mr-3">
                      <i className="fab fa-meta text-white"></i>
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-neutral-800">Meta Account</h3>
                      <p className="text-neutral-600 text-sm">Page ID: {config.page_id}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 mb-4">
                  <div className="flex items-center text-neutral-600 text-sm">
                    <i className="fas fa-id-card text-primary mr-2"></i>
                    <span className="font-medium">App ID:</span>
                    <span className="ml-2 font-mono text-xs bg-neutral-100 px-2 py-1 rounded">
                      {config.app_id?.substring(0, 10)}...
                    </span>
                  </div>
                  <div className="flex items-center text-neutral-600 text-sm">
                    <i className="fas fa-clock text-primary mr-2"></i>
                    <span className="font-medium">Created:</span>
                    <span className="ml-2">
                      {new Date(config.created_at!).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex space-x-2">
                  <button
                    onClick={() => handleEditConfig(config)}
                    className="flex-1 bg-primary text-white py-2 px-3 rounded-lg text-sm font-semibold hover:bg-primary-dark flex items-center justify-center transition-colors duration-200"
                  >
                    <i className="fas fa-edit mr-1"></i>
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteConfig(config.id!)}
                    className="bg-error text-white py-2 px-3 rounded-lg text-sm font-semibold hover:bg-error-dark transition-colors duration-200"
                    title="Delete Configuration"
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add/Edit Form */}
      {showAddForm && (
        <div className="bg-white rounded-lg shadow-lg p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-neutral-800 mb-2">
              {editingConfig ? 'Edit Meta Webhook Account' : 'Add New Meta Webhook Account'}
            </h2>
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
                  placeholder="Enter Meta Ads App ID"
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
                  placeholder="Enter Meta Ads App Secret"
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
                    {editingConfig ? 'Updating...' : 'Creating...'}
                  </>
                ) : (
                  <>
                    <i className="fas fa-save mr-2"></i>
                    {editingConfig ? 'Update Configuration' : 'Create Configuration'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleTestConnection}
                disabled={saving || !formData.app_id || !formData.app_secret || !formData.page_id || !formData.page_token}
                className="px-6 py-3 bg-success text-white font-semibold rounded-lg hover:bg-success-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200"
              >
                <i className="fas fa-plug mr-2"></i>
                Test Connection
              </button>

              <button
                type="button"
                onClick={handleCancel}
                className="px-6 py-3 bg-neutral-500 text-white font-semibold rounded-lg hover:bg-neutral-600 flex items-center transition-colors duration-200"
              >
                <i className="fas fa-times mr-2"></i>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Empty State */}
      {configs.length === 0 && !showAddForm && (
        <div className="bg-white rounded-lg shadow-lg p-12 text-center">
          <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fab fa-meta text-neutral-400 text-2xl"></i>
          </div>
          <h3 className="text-xl font-bold text-neutral-800 mb-2">No Meta Webhook Accounts</h3>
          <p className="text-neutral-600 mb-6">
            You haven't configured any Meta Webhook accounts yet. Add your first account to start importing leads.
          </p>
          <button
            onClick={() => setShowAddForm(true)}
            className="bg-primary text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-dark flex items-center mx-auto transition-colors duration-200"
          >
            <i className="fas fa-plus mr-2"></i>
            Add Your First Account
          </button>
        </div>
      )}
    </div>
  );
}

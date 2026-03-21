import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { RuleManagementService } from '../../services/ruleManagementService';
import { DefaultRulesService } from '../../services/defaultRulesService';
import { API_BASE_URL } from '../../api';
import PasswordInput from '../../components/PasswordInput';

interface MetaWebhookConfig {
  id?: string;
  organization_id: string;
  app_id: string;
  app_secret: string;
  page_id: string;
  page_token: string;
  assignment_rule?: string | null;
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
  const [syncingLeads, setSyncingLeads] = useState(false);
  const [subscribingPage, setSubscribingPage] = useState(false);

  useEffect(() => {
    const active = showAddForm || editingConfig !== null;
    const detail = active
      ? { disabled: true, message: 'Please save or cancel the configuration before navigating away.' }
      : { disabled: false };

    window.dispatchEvent(
      new CustomEvent('lead-profile-edit-state-change', {
        detail
      })
    );

    return () => {
      window.dispatchEvent(
        new CustomEvent('lead-profile-edit-state-change', {
          detail: { disabled: false }
        })
      );
    };
  }, [showAddForm, editingConfig]);

  // Form state - all 4 required fields
  const [formData, setFormData] = useState({
    app_id: '',
    app_secret: '',
    page_id: '',
    page_token: '',
    assignment_rule: '' as string | null
  });

  // Form rule assignment state
  const [forms, setForms] = useState<Array<{ id: string; form_id: string; form_name: string; current_rule_id: string | null }>>([]);
  const [rules, setRules] = useState<Array<{ id: string; rule_name: string }>>([]);
  const [loadingForms, setLoadingForms] = useState(false);
  const [updatingRule, setUpdatingRule] = useState<string | null>(null);
  const [syncingForms, setSyncingForms] = useState(false);
  const [syncingFormId, setSyncingFormId] = useState<string | null>(null);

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

  // Load forms and rules for assignment
  const loadFormsAndRules = useCallback(async () => {
    const orgId = user?.organization_id || user?.id;
    if (!orgId) {
      console.log('⚠️ No organization ID available');
      return;
    }

    try {
      setLoadingForms(true);
      console.log('🔄 Loading forms for organization:', orgId);

      // Ensure default rules exist before loading
      if (user?.role === 'organization') {
        await DefaultRulesService.ensureDefaultRules(orgId);
      }

      const [formsRes, rulesList, rulesCheckRes] = await Promise.all([
        supabase
          .from('meta_forms')
          .select('id, form_id, form_name, assignment_rule')
          .eq('organization_id', orgId)
          .order('form_name', { ascending: true }),
        RuleManagementService.getOrganizationRules(orgId),
        // Also check for all rules (including those without agents)
        supabase
          .from('assignment_rules')
          .select('id, rule_name, is_active, is_default')
          .eq('organization_id', orgId)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: true })
      ]);

      if (formsRes.error) {
        console.error('❌ Error loading forms:', formsRes.error);
        throw formsRes.error;
      }

      console.log('📋 Forms loaded:', formsRes.data?.length || 0);
      console.log('📋 Rules from RuleManagementService:', rulesList?.length || 0);
      console.log('📋 All rules from DB:', rulesCheckRes.data?.length || 0);

      // Use rules from direct DB query - this includes all rules regardless of agents
      // RuleManagementService only returns rules with agents, so use the direct query
      // Filter to only include active rules for the dropdown
      const allRules = (rulesCheckRes.data || rulesList || []).filter((r: { is_active?: boolean }) => r.is_active !== false);

      console.log('📋 Using rules:', allRules?.length || 0);

      // Map assignment rules to forms using the assignment_rule column
      // Include all rules in the map (even inactive ones) so we can show existing assignments
      const allRulesForMap = rulesCheckRes.data || rulesList || [];
      const rulesMap = new Map(allRulesForMap.map((r: { id: string; rule_name?: string; name?: string }) => [r.id, r.rule_name || r.name || 'Unnamed Rule']));
      const formsWithRules = (formsRes.data || []).map((f: { id: string; form_id: string; form_name: string; assignment_rule?: string }) => {
        const ruleId = f.assignment_rule || null;
        return {
          id: f.id,
          form_id: f.form_id,
          form_name: f.form_name,
          current_rule_id: ruleId,
          rule_name: ruleId ? rulesMap.get(ruleId) : undefined
        };
      });
      setForms(formsWithRules);
      // Map rules - handle both RuleManagementService format and direct DB format
      // Only include active rules for selection
      const mappedRules = allRules.map((r: { id: string; rule_name?: string; name?: string }) => ({
        id: r.id,
        rule_name: r.rule_name || r.name || 'Unnamed Rule'
      }));
      console.log('📋 Mapped rules:', mappedRules);
      setRules(mappedRules);
    } catch (err) {
      console.error('❌ Error loading forms and rules:', err);
    } finally {
      setLoadingForms(false);
    }
  }, [user?.organization_id, user?.id, user?.role]);

  // Update form assignment rule
  const handleUpdateFormRule = async (formId: string, ruleId: string | null) => {
    try {
      setUpdatingRule(formId);

      // Optimistically update the UI immediately
      setForms(prevForms => prevForms.map(f => {
        if (f.id === formId) {
          const selectedRule = rules.find(r => r.id === ruleId);
          return {
            ...f,
            current_rule_id: ruleId,
            rule_name: selectedRule?.rule_name
          };
        }
        return f;
      }));

      const url = `${API_BASE_URL}/api/meta-forms/forms/${formId}/assignment-rule`;
      const requestBody = { rule_id: ruleId };

      console.log('🔄 Updating assignment rule:', {
        url,
        formId,
        ruleId,
        requestBody,
        apiBaseUrl: API_BASE_URL
      });

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      console.log('📡 Response status:', res.status, res.statusText);

      if (!res.ok) {
        const errorText = await res.text();
        let errorData;
        try {
          errorData = JSON.parse(errorText);
        } catch {
          errorData = { error: errorText || `HTTP ${res.status}: ${res.statusText}` };
        }
        console.error('❌ API Error:', errorData);
        // Revert on error
        await loadFormsAndRules();
        throw new Error(errorData.error || errorData.message || `Failed to update rule: ${res.status} ${res.statusText}`);
      }

      const responseData = await res.json();
      console.log('✅ Assignment rule update success:', responseData);

      // Reload to ensure we have the latest from API
      await loadFormsAndRules();
      setSuccess(`Assignment rule ${ruleId ? 'assigned' : 'removed'} successfully!`);
    } catch (err) {
      setError(`Failed to update assignment rule: ${err instanceof Error ? err.message : 'Unknown error'}`);
      // Reload on error to revert optimistic update
      await loadFormsAndRules();
    } finally {
      setUpdatingRule(null);
    }
  };

  // Sync forms from Meta
  const handleSyncForms = async () => {
    const orgId = user?.organization_id || user?.id;
    if (!orgId || !configs.length) {
      setError('Please configure a Meta webhook account first');
      return;
    }

    try {
      setSyncingForms(true);
      setError(null);
      setSuccess(null);

      // Use the first config to sync forms
      const config = configs[0];

      console.log('🔄 Syncing forms from Meta...', {
        organization_id: orgId,
        meta_config_id: config.id,
        page_id: config.page_id,
        platform: 'facebook'
      });

      const res = await fetch(`${API_BASE_URL}/api/meta-forms/forms/fetch-from-meta`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_id: orgId,
          meta_config_id: config.id,
          page_id: (config.page_id || '').trim(), // Trim whitespace
          page_token: config.page_token,
          platform: 'facebook' // Default to facebook
        })
      });

      if (!res.ok) {
        const errorText = await res.text();
        let errorData;
        try {
          errorData = JSON.parse(errorText);
        } catch {
          errorData = { error: errorText || 'Failed to sync forms' };
        }
        console.error('❌ Sync failed:', errorData);
        throw new Error(errorData.error || errorData.message || 'Failed to sync forms');
      }

      const data = await res.json();
      console.log('✅ Sync response:', data);

      if (data.fetched === 0) {
        setSuccess('No forms found on Meta. Make sure you have active lead forms on your Meta page.');
      } else {
        setSuccess(`Successfully synced ${data.fetched || 0} forms from Meta! ${data.saved || 0} new, ${data.updated || 0} updated.`);
      }

      // Reload forms after a short delay to ensure database is updated
      setTimeout(async () => {
        await loadFormsAndRules();
      }, 500);
    } catch (err) {
      console.error('❌ Sync error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setError(`Failed to sync forms: ${errorMessage}`);
    } finally {
      setSyncingForms(false);
    }
  };

  const handleSyncLeads = async () => {
    try {
      setSyncingLeads(true);
      setSuccess(null);
      setError(null);

      // Use the API to trigger lead fetch
      const response = await fetch(`${API_BASE_URL}/api/leads/fetch-now`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        // Calculate total leads from results array
        let totalLeads = 0;
        let successfulForms = 0;

        if (Array.isArray(data.results)) {
          data.results.forEach((res: { success: boolean; leads?: unknown[]; savedCount?: number }) => {
            if (res.success) {
              successfulForms++;
              totalLeads += (res.leads?.length || res.savedCount || 0);
            }
          });
        }

        setSuccess(`✅ Successfully synced leads! Processed ${successfulForms} forms and found ${totalLeads} leads.`);
      } else {
        setError(data.message || 'Failed to fetch leads');
      }
    } catch (err) {
      console.error('Error fetching leads:', err);
      setError('Failed to fetch leads. Ensure backend is running.');
    } finally {
      setSyncingLeads(false);
    }
  };

  const handleSyncFormLeads = async (formId: string, formName: string) => {
    try {
      setSyncingFormId(formId);
      setSuccess(null);
      setError(null);

      const res = await fetch(`${API_BASE_URL}/api/meta-forms/forms/${formId}/sync-leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || errorData.message || 'Failed to sync leads for form');
      }

      const data = await res.json();
      setSuccess(`✅ Successfully synced leads for "${formName}"! Found ${data.newLeads} new leads.`);
    } catch (err) {
      console.error('Error syncing leads for form:', err);
      setError(`Failed to sync leads for form: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSyncingFormId(null);
    }
  };

  const handleSubscribePage = async () => {
    if (!configs.length) {
      setError('Please configure Meta credentials first');
      return;
    }

    try {
      setSubscribingPage(true);
      setError(null);
      setSuccess(null);

      const config = configs[0];
      const res = await fetch(`${API_BASE_URL}/api/meta-forms/subscribe-page`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          page_id: config.page_id,
          page_token: config.page_token
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to subscribe page');
      }

      setSuccess('✅ Successfully connected Page to Meta App! Your leads will now arrive in real-time.');
    } catch (err) {
      console.error('Error subscribing page:', err);
      setError(`Page connection failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSubscribingPage(false);
    }
  };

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
      assignment_rule: formData.assignment_rule || null,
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
      setFormData({ app_id: '', app_secret: '', page_id: '', page_token: '', assignment_rule: null });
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

  // Cancel form
  const handleCancel = () => {
    setFormData({ app_id: '', app_secret: '', page_id: '', page_token: '', assignment_rule: null });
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
      loadFormsAndRules();
    }
  }, [user?.id, loadConfigs, loadFormsAndRules]);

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
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Meta Assignment Rules</h1>
              <p className="text-neutral-600 text-lg">
                Configure automated lead assignment rules for your Meta Ads forms
              </p>
            </div>
          </div>


        </div>
      </div>

      {/* Webhook Configuration Details */}
      <div className="bg-white rounded-lg shadow-lg p-6 mb-8 border border-neutral-200">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-neutral-800">App Configuration</h3>
          {configs.length > 0 && (
            <button
              onClick={() => {
                setFormData({
                  app_id: configs[0].app_id || '',
                  app_secret: configs[0].app_secret || '',
                  page_id: configs[0].page_id,
                  page_token: configs[0].page_token,
                  assignment_rule: configs[0].assignment_rule || ''
                });
                setEditingConfig(configs[0]);
                setShowAddForm(true);
              }}
              className="text-primary hover:text-primary-dark text-sm font-semibold"
            >
              <i className="fas fa-edit mr-1"></i>
              Edit App Settings
            </button>
          )}
        </div>

        {configs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold text-neutral-600 mb-2">App ID</label>
              <div className="bg-neutral-50 border border-neutral-300 rounded-lg px-3 py-2 text-sm text-neutral-700 font-mono">
                {configs[0].app_id || <span className="text-neutral-400 italic">Not configured</span>}
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-neutral-600 mb-2">App Secret</label>
              <div className="bg-neutral-50 border border-neutral-300 rounded-lg px-3 py-2 text-sm text-neutral-700 font-mono">
                {configs[0].app_secret ? '••••••••••••••••' : <span className="text-neutral-400 italic">Not configured</span>}
              </div>
            </div>
            {configs[0].assignment_rule && (
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-neutral-600 mb-2">Default Assignment Rule</label>
                <div className="inline-flex items-center px-3 py-2 rounded-lg bg-primary/10 text-primary border border-primary/20 text-sm font-medium">
                  <i className="fas fa-link mr-2"></i>
                  {rules.find(r => r.id === configs[0].assignment_rule)?.rule_name || 'Assigned Rule'}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-neutral-500 italic text-sm">
            No app configuration found. Please add an account.
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow-lg p-6 mb-8 border border-neutral-200">
        <h3 className="text-lg font-bold text-neutral-800 mb-4">Webhook Configuration</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-neutral-600 mb-2">
              Webhook URL
              <span className="ml-2 text-xs font-normal text-neutral-400 bg-neutral-100 px-2 py-0.5 rounded-full">
                {API_BASE_URL.includes('localhost') ? 'Local Environment' : 'Production Environment'}
              </span>
            </label>
            <div className="flex items-center">
              <input
                type="text"
                readOnly
                value={`${API_BASE_URL}/webhook/facebook-leadgen`}
                className="w-full bg-neutral-50 border border-neutral-300 rounded-l-lg px-3 py-2 text-sm text-neutral-700 font-mono"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`${API_BASE_URL}/webhook/facebook-leadgen`);
                  setSuccess('Webhook URL copied to clipboard!');
                  setTimeout(() => setSuccess(null), 3000);
                }}
                className="bg-neutral-100 border border-l-0 border-neutral-300 rounded-r-lg px-3 py-2 hover:bg-neutral-200 transition-colors"
                title="Copy Webhook URL"
              >
                <i className="fas fa-copy text-neutral-600"></i>
              </button>
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Configure this in your Meta App Dashboard under Webhooks
            </p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-600 mb-2">Verify Token</label>
            <div className="flex items-center">
              <input
                type="text"
                readOnly
                value="maxpine_secret_token_2024"
                className="w-full bg-neutral-50 border border-neutral-300 rounded-l-lg px-3 py-2 text-sm text-neutral-700 font-mono"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText("maxpine_secret_token_2024");
                  setSuccess('Verify Token copied to clipboard!');
                  setTimeout(() => setSuccess(null), 3000);
                }}
                className="bg-neutral-100 border border-l-0 border-neutral-300 rounded-r-lg px-3 py-2 hover:bg-neutral-200 transition-colors"
                title="Copy Verify Token"
              >
                <i className="fas fa-copy text-neutral-600"></i>
              </button>
            </div>
            <p className="text-xs text-neutral-500 mt-1">Use this token to verify the webhook connection</p>
          </div>
        </div>

        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4 flex flex-col gap-3">
          <div className="flex gap-3">
            <i className="fas fa-info-circle text-blue-500 mt-0.5"></i>
            <div>
              <h4 className="font-semibold text-blue-800 text-sm">Critical Step: Subscribe App to Page</h4>
              <p className="text-sm text-blue-700 mt-1">
                Simply configuring the webhook isn't enough. You must also <strong>subscribe your Meta App to the Facebook Page</strong> to receive events.
              </p>
            </div>
          </div>
          <div className="flex justify-end mt-2">
            <button
              onClick={handleSubscribePage}
              disabled={subscribingPage || !configs.length}
              className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center shadow-sm ${subscribingPage || !configs.length ? 'bg-blue-200 text-blue-500 cursor-not-allowed' : 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800'
                }`}
            >
              {subscribingPage ? (
                <><i className="fas fa-circle-notch fa-spin mr-2"></i> Connecting...</>
              ) : (
                <><i className="fas fa-link mr-2"></i> Connect Page to App Now</>
              )}
            </button>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={async () => {
              try {
                const orgId = user?.organization_id || user?.id;
                if (!orgId) {
                  setError('Organization ID not found. Please reload the page.');
                  return;
                }

                setSuccess(null);
                setError(null);
                const res = await fetch(`${API_BASE_URL}/webhook/facebook-leadgen/test?organization_id=${orgId}`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    object: 'page',
                    entry: [{
                      id: configs[0]?.page_id || 'test-page-id',
                      changes: [{ field: 'leadgen', value: { leadgen_id: 'test-lead-id' } }]
                    }]
                  })
                });

                if (res.ok) {
                  await res.json();
                  setSuccess('✅ Webhook Test Sent! A test lead "Test User" has been created.');
                } else {
                  const text = await res.text();
                  let errMsg = text;
                  try {
                    const json = JSON.parse(text);
                    // Show detailed message if available
                    errMsg = `${json.error || 'Error'} ${json.message ? ` - ${json.message}` : ''}`;
                    if (!json.error && !json.message) errMsg = text;
                  } catch {
                    // JSON parse failed, use raw text
                  }
                  setError(`Test Failed: ${errMsg}`);
                }
              } catch (err) {
                setError(`Network Error: ${err instanceof Error ? err.message : 'Unknown'}`);
              }
            }}
            className="px-4 py-2 bg-neutral-800 text-white rounded-lg hover:bg-neutral-700 flex items-center transition-colors"
          >
            <i className="fas fa-paper-plane mr-2"></i>
            Send Test Webhook Event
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
                <label className="block text-sm font-semibold text-neutral-600">App ID <span className="text-error">*</span></label>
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
                <label className="block text-sm font-semibold text-neutral-600">App Secret <span className="text-error">*</span></label>
                <PasswordInput
                  placeholder="Enter Meta Ads App Secret"
                  value={formData.app_secret}
                  onChange={(e) => setFormData(prev => ({ ...prev, app_secret: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-neutral-600">Page ID <span className="text-error">*</span></label>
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
                <label className="block text-sm font-semibold text-neutral-600">Page Token <span className="text-error">*</span></label>
                <PasswordInput
                  placeholder="Enter Facebook Page Access Token"
                  value={formData.page_token}
                  onChange={(e) => setFormData(prev => ({ ...prev, page_token: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200"
                  required
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="block text-sm font-semibold text-neutral-600">Default Assignment Rule (Fallback)</label>
                <select
                  value={formData.assignment_rule || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, assignment_rule: e.target.value || null }))}
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200 bg-white"
                >
                  <option value="">No Default Rule (Recommended: Select one)</option>
                  {rules.map(rule => (
                    <option key={rule.id} value={rule.id}>{rule.rule_name}</option>
                  ))}
                </select>
                <p className="text-xs text-neutral-500 mt-1">
                  This rule will be applied if no form-specific assignment rule is configured.
                </p>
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

      <div className="mb-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-neutral-800">Form Assignment Rules</h2>
          <div className="flex space-x-3">
            <button
              onClick={handleSyncForms}
              disabled={syncingForms || configs.length === 0}
              className="bg-white border border-primary text-primary px-4 py-2 rounded-lg font-semibold hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200 text-sm"
            >
              {syncingForms ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Syncing...
                </>
              ) : (
                <>
                  <i className="fas fa-sync mr-2"></i>
                  Sync Forms
                </>
              )}
            </button>
            <button
              onClick={handleSyncLeads}
              disabled={syncingLeads}
              className="bg-primary text-white px-4 py-2 rounded-lg font-semibold hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors duration-200 text-sm"
            >
              {syncingLeads ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Syncing...
                </>
              ) : (
                <>
                  <i className="fas fa-download mr-2"></i>
                  Sync Leads Now
                </>
              )}
            </button>
          </div>
        </div>
        <p className="text-neutral-600 mb-4">
          Set assignment rules for each Meta form. Leads from these forms will be automatically assigned to agents according to the selected rule.
        </p>

        {loadingForms ? (
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="animate-pulse">
              <div className="h-4 bg-neutral-200 rounded w-1/3 mb-4"></div>
              <div className="h-4 bg-neutral-200 rounded w-1/2"></div>
            </div>
          </div>
        ) : forms.length === 0 ? (
          <div className="bg-white rounded-lg shadow-lg p-6 text-center border">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fab fa-meta text-neutral-400 text-2xl"></i>
            </div>
            <h3 className="text-lg font-semibold text-neutral-900 mb-2">No Forms Found</h3>
            <p className="text-neutral-600 mb-6">
              Forms will appear here after they are synced from Meta. Click the button below to sync forms from your Meta account.
            </p>
            <button
              onClick={handleSyncForms}
              disabled={syncingForms || configs.length === 0}
              className="bg-primary text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed flex items-center mx-auto transition-colors duration-200"
            >
              {syncingForms ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Syncing Forms...
                </>
              ) : (
                <>
                  <i className="fas fa-sync mr-2"></i>
                  Sync Forms from Meta
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-lg border">
            <div className="divide-y">
              {forms.map((form) => (
                <div key={form.id} className="p-4 hover:bg-neutral-50 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-neutral-900">{form.form_name}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-sm text-neutral-500">ID: {form.form_id}</p>
                        {form.current_rule_id && (() => {
                          const selectedRule = rules.find(r => r.id === form.current_rule_id);
                          return selectedRule ? (
                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
                              <i className="fas fa-link mr-1"></i>
                              {selectedRule.rule_name}
                            </span>
                          ) : null;
                        })()}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {rules.length === 0 ? (
                        <div className="flex flex-col items-end gap-1">
                          <select
                            disabled
                            className="px-3 py-2 border border-neutral-300 rounded-lg bg-neutral-100 text-sm text-neutral-500 min-w-[180px] cursor-not-allowed"
                          >
                            <option>No Rules Available</option>
                          </select>
                          <span className="text-xs text-neutral-500">
                            <a
                              href="/lead-management/create"
                              className="text-primary hover:underline"
                            >
                              Create a rule
                            </a>
                            {' '}to assign leads automatically
                          </span>
                        </div>
                      ) : (
                        <select
                          value={form.current_rule_id || ''}
                          onChange={(e) => handleUpdateFormRule(form.id, e.target.value || null)}
                          disabled={updatingRule === form.id}
                          className="px-3 py-2 border border-neutral-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-primary focus:border-primary disabled:opacity-50 min-w-[180px]"
                        >
                          <option value="">No Rule</option>
                          {rules.map((rule) => (
                            <option key={rule.id} value={rule.id}>{rule.rule_name}</option>
                          ))}
                        </select>
                      )}
                      {updatingRule === form.id && (
                        <i className="fas fa-spinner fa-spin text-primary"></i>
                      )}

                      <button
                        onClick={() => handleSyncFormLeads(form.id, form.form_name)}
                        disabled={syncingFormId === form.id || syncingLeads}
                        className="p-2 text-primary hover:bg-primary/10 rounded-lg transition-colors disabled:opacity-50"
                        title="Sync leads for this form"
                      >
                        {syncingFormId === form.id ? (
                          <i className="fas fa-spinner fa-spin"></i>
                        ) : (
                          <i className="fas fa-sync-alt"></i>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { supabase } from '../../../../supabase/lib/supabase';
import { RuleManagementService } from '../../services/ruleManagementService';
import { API_BASE_URL } from '../../api';

interface MetaWebhookConfig {
  id: string;
  organization_id: string;
  app_id: string;
  page_id: string;
  page_token: string;
  created_at: string;
}

export default function WebhookIntegrations() {
  const { data: user, loading: profileLoading } = useProfile();
  const navigate = useNavigate();
  const [metaWebhookConfigs, setMetaWebhookConfigs] = useState<MetaWebhookConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forms, setForms] = useState<Array<{id: string; form_id: string; form_name: string; current_rule_id: string | null; rule_name?: string}>>([]);
  const [rules, setRules] = useState<Array<{id: string; rule_name: string}>>([]);
  const [loadingForms, setLoadingForms] = useState(false);
  const [showFormRules, setShowFormRules] = useState(false);
  const [updatingRule, setUpdatingRule] = useState<string | null>(null);
  const [syncingForms, setSyncingForms] = useState(false);

  // Load webhook configurations
  const loadMetaWebhookConfigs = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('meta_webhook_config')
        .select('*')
        .eq('organization_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setMetaWebhookConfigs(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load webhook configurations');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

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
      
      // Build query - for administrators, also load forms with NULL organization_id
      let formsQuery = supabase
        .from('meta_forms')
        .select('id, form_id, form_name, assignment_rule, organization_id')
        .order('form_name', { ascending: true });
      
      // For administrators, load all forms (including those with NULL organization_id)
      // For other roles, filter by organization_id
      if (user?.role === 'administrator') {
        // Administrators can see all forms - don't filter by organization_id
        // This allows them to see forms that might have NULL organization_id
      } else {
        formsQuery = formsQuery.eq('organization_id', orgId);
      }
      
      const [formsRes, rulesList, rulesCheckRes] = await Promise.all([
        formsQuery,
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
      
      // Use rules from direct DB query if RuleManagementService returns empty (rules without agents)
      const allRules = rulesList && rulesList.length > 0 
        ? rulesList 
        : (rulesCheckRes.data || []);
      
      console.log('📋 Using rules:', allRules?.length || 0);
      
      // Map assignment rules to forms using the assignment_rule column
      interface Rule {
        id: string;
        rule_name?: string;
        name?: string;
      }
      interface Form {
        id: string;
        form_id: string;
        form_name: string;
        assignment_rule?: string | null;
      }
      const rulesMap = new Map(allRules.map((r: Rule) => [r.id, r.rule_name || r.name || 'Unnamed Rule']));
      const formsWithRules = (formsRes.data || []).map((f: Form) => {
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
      const mappedRules = (allRules || []).map((r: Rule) => ({ 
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
  const handleUpdateFormRule = useCallback(async (formId: string, ruleId: string | null) => {
    try {
      console.log('🔄 handleUpdateFormRule called:', { formId, ruleId, formIdType: typeof formId, formIdLength: formId?.length });
      
      // Validate form exists in current state before making API call
      const formExists = forms.find(f => f.id === formId);
      console.log('🔍 Form lookup result:', { 
        formExists: !!formExists, 
        formId, 
        totalForms: forms.length,
        formIds: forms.map(f => f.id),
        formNames: forms.map(f => f.form_name)
      });
      
      if (!formExists) {
        console.error('❌ Form not found in current state:', formId);
        console.error('❌ Available forms:', forms.map(f => ({ id: f.id, form_name: f.form_name, form_id: f.form_id })));
        console.error('❌ Current user:', { id: user?.id, role: user?.role, organization_id: user?.organization_id });
        
        // Try to reload forms in case they were updated
        console.log('🔄 Reloading forms...');
        await loadFormsAndRules();
        
        // Check again after reload
        const formStillNotFound = !forms.find(f => f.id === formId);
        if (formStillNotFound) {
          console.warn('⚠️ Form still not in loaded list after reload. Proceeding with API call - backend will validate.');
          console.warn('⚠️ This might happen if the form belongs to a different organization.');
        } else {
          console.log('✅ Form found after reload!');
        }
      } else {
        console.log('✅ Form found in current state:', { 
          id: formExists.id, 
          form_name: formExists.form_name,
          current_rule_id: formExists.current_rule_id 
        });
      }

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
      
      // Verify formId is a valid UUID format
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const isValidUUID = uuidRegex.test(formId);
      
      if (!isValidUUID) {
        console.error('❌ Invalid UUID format:', formId);
        throw new Error(`Invalid form ID format. Expected UUID, got: ${formId}`);
      }
      
      // Encode the formId for URL (though UUIDs shouldn't need encoding)
      const encodedFormId = encodeURIComponent(formId);
      const url = `${API_BASE_URL}/api/meta-forms/forms/${encodedFormId}/assignment-rule`;
      const requestBody = { rule_id: ruleId };
      
      console.log('🔄 Updating assignment rule:', {
        url,
        formId,
        encodedFormId,
        formName: formExists?.form_name,
        formMetaId: formExists?.form_id,
        ruleId,
        requestBody,
        apiBaseUrl: API_BASE_URL,
        isValidUUID
      });
      
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      console.log('📡 Response status:', res.status, res.statusText);
      console.log('📡 Response headers:', Object.fromEntries(res.headers.entries()));
      
      if (!res.ok) {
        const errorText = await res.text();
        let errorData;
        try {
          errorData = JSON.parse(errorText);
        } catch {
          errorData = { error: errorText || `HTTP ${res.status}: ${res.statusText}` };
        }
        console.error('❌ API Error Response:', {
          status: res.status,
          statusText: res.statusText,
          errorData,
          errorText,
          formId,
          formName: formExists?.form_name,
          formMetaId: formExists?.form_id,
          organizationId: user?.organization_id || user?.id,
          url
        });
        
        // Revert on error
        await loadFormsAndRules();
        
        // Show user-friendly error message
        const errorMessage = errorData.error || errorData.message || `Failed to update rule: ${res.status} ${res.statusText}`;
        if (errorMessage.includes('Form not found')) {
          const detailedError = `The form "${formExists?.form_name || formId}" (ID: ${formId}) was not found in the database. 
          
Possible causes:
1. The backend server needs to be restarted to apply the latest code changes
2. The form may have been deleted
3. You may not have permission to access this form

Please check the backend server logs for more details.`;
          throw new Error(detailedError);
        }
        throw new Error(errorMessage);
      }
      
      const responseData = await res.json();
      console.log('✅ Assignment rule update success:', responseData);
      
      // Reload to ensure we have the latest from API
      await loadFormsAndRules();
    } catch (err) {
      console.error('❌ Failed to update assignment rule:', err);
      console.error('❌ Error details:', {
        message: err instanceof Error ? err.message : String(err),
        formId,
        ruleId
      });
      // Reload on error to revert optimistic update
      await loadFormsAndRules();
      // TODO: Show error message to user
    } finally {
      setUpdatingRule(null);
    }
  }, [forms, loadFormsAndRules, rules, user?.id, user?.role, user?.organization_id]);

  // Sync forms from Meta
  const handleSyncForms = useCallback(async () => {
    const orgId = user?.organization_id || user?.id;
    if (!orgId || !metaWebhookConfigs.length) {
      console.log('⚠️ Missing organization ID or configs');
      return;
    }

    try {
      setSyncingForms(true);
      
      // Use the first config to sync forms
      const config = metaWebhookConfigs[0];
      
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
      
      // Reload forms after a short delay to ensure database is updated
      setTimeout(async () => {
        await loadFormsAndRules();
      }, 500);
    } catch (err) {
      console.error('❌ Failed to sync forms:', err);
    } finally {
      setSyncingForms(false);
    }
  }, [user?.organization_id, user?.id, metaWebhookConfigs, loadFormsAndRules]);

  // Load webhook configurations on mount and when user changes
  useEffect(() => {
    if (user?.id) {
      loadMetaWebhookConfigs();
      if (showFormRules) {
        loadFormsAndRules();
      }
    }
  }, [user?.id, showFormRules, loadMetaWebhookConfigs, loadFormsAndRules]);

  const handleConfigureMetaWebhook = () => {
    navigate('/integrations/meta-webhook-config');
  };

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-4"></div>
          <div className="h-4 bg-neutral-200 rounded w-1/2 mb-8"></div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-64 bg-neutral-200 rounded-lg"></div>
            ))}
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
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-code text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Webhook Integrations</h1>
              <p className="text-neutral-600 text-lg">
                Configure webhooks to automatically receive leads from external platforms
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-error/10 border border-error/20 rounded-lg p-4 mb-6">
            <div className="flex items-center">
              <i className="fas fa-exclamation-triangle text-error mr-2"></i>
              <span className="text-error font-medium">Error: {error}</span>
            </div>
          </div>
        )}
      </div>

      {/* Available Webhook Integrations */}
      <div className="mb-8">
        <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Available Webhook Integrations</h2>
        
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Meta Webhook */}
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fab fa-meta text-white text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">Meta Webhook</h3>
                <p className="text-neutral-600 text-sm">
                  Configure Meta Ads with your business credentials
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Direct API integration</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Business Manager support</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Webhook-based lead import</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Organization-level management</span>
              </div>
            </div>

            <button
              onClick={handleConfigureMetaWebhook}
              className="w-full bg-primary text-white px-4 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center justify-center"
            >
              <i className="fas fa-cog mr-2"></i>
              {metaWebhookConfigs.length > 0 ? 'Manage Meta Webhook' : 'Configure Meta Webhook'}
            </button>

            {metaWebhookConfigs.length > 0 && (
              <>
                <div className="mt-4 p-3 bg-success/10 border border-success/20 rounded-lg">
                  <div className="flex items-center text-success text-sm">
                    <i className="fas fa-check-circle mr-2"></i>
                    <span className="font-medium">Configured</span>
                  </div>
                  <div className="text-xs text-neutral-600 mt-1">
                    {metaWebhookConfigs.length} configuration(s) active
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowFormRules(!showFormRules);
                    if (!showFormRules) {
                      loadFormsAndRules();
                    }
                  }}
                  className="mt-3 w-full bg-primary/10 text-primary px-4 py-2 rounded-lg hover:bg-primary/20 transition-colors duration-200 text-sm font-medium flex items-center justify-center"
                >
                  <i className={`fas ${showFormRules ? 'fa-chevron-up' : 'fa-chevron-down'} mr-2`}></i>
                  {showFormRules ? 'Hide' : 'Manage'} Form Rules
                </button>
              </>
            )}
          </div>

          {/* Generic Webhook */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-code text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">Custom Webhook</h3>
                <p className="text-neutral-500 text-sm">
                  Generic webhook endpoint for custom integrations
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Custom payload support</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Field mapping configuration</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Authentication options</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Real-time processing</span>
              </div>
            </div>

            <button
              disabled
              className="w-full bg-neutral-300 text-neutral-500 px-4 py-3 rounded-lg cursor-not-allowed font-medium flex items-center justify-center"
            >
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>

          {/* Zapier Integration */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-bolt text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">Zapier Integration</h3>
                <p className="text-neutral-500 text-sm">
                  Connect with 5000+ apps via Zapier
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">5000+ app integrations</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">No-code automation</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Multi-step workflows</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Real-time triggers</span>
              </div>
            </div>

            <button
              disabled
              className="w-full bg-neutral-300 text-neutral-500 px-4 py-3 rounded-lg cursor-not-allowed font-medium flex items-center justify-center"
            >
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>
        </div>
      </div>

      {/* Current Webhook Configurations */}
      {metaWebhookConfigs.length > 0 && (
        <div className="mb-8">
          <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Active Webhook Configurations</h2>
          
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {metaWebhookConfigs.map((config) => (
              <div key={config.id} className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center">
                    <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mr-4">
                      <i className="fab fa-meta text-white"></i>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-neutral-900">Meta Webhook</h3>
                      <p className="text-sm text-neutral-600">App ID: {config.app_id}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-success/10 text-success border border-success/20">
                    <span className="w-2 h-2 rounded-full mr-2 bg-success"></span>
                    Active
                  </span>
                </div>
                
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-1">Page ID</label>
                    <p className="text-sm text-neutral-900 bg-neutral-50 px-3 py-2 rounded border">
                      {config.page_id}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-1">Created</label>
                    <p className="text-sm text-neutral-900 bg-neutral-50 px-3 py-2 rounded border">
                      {new Date(config.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                
                <div className="mt-4 pt-4 border-t border-neutral-200 flex items-center justify-between">
                  <button
                    onClick={handleConfigureMetaWebhook}
                    className="text-primary hover:text-primary-dark text-sm font-medium flex items-center"
                  >
                    <i className="fas fa-edit mr-2"></i>
                    Edit Configuration
                  </button>
                  <button
                    onClick={() => {
                      setShowFormRules(!showFormRules);
                      if (!showFormRules) {
                        loadFormsAndRules();
                      }
                    }}
                    className="text-primary hover:text-primary-dark text-sm font-medium flex items-center"
                  >
                    <i className="fas fa-link mr-2"></i>
                    Manage Rules
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Webhook Setup Guide */}
      {metaWebhookConfigs.length === 0 && (
        <div className="mb-8">
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center mb-4">
              <div className="w-12 h-12 bg-info rounded-lg flex items-center justify-center mr-4">
                <i className="fas fa-info-circle text-white"></i>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-neutral-900">Webhook Setup Guide</h3>
                <p className="text-neutral-600">Learn how to configure webhooks for automatic lead import</p>
              </div>
            </div>
            
            <div className="space-y-4">
              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">1</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Choose Your Platform</h4>
                  <p className="text-sm text-neutral-600">Select the platform you want to integrate with (currently supporting Meta/Facebook)</p>
                </div>
              </div>
              
              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">2</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Configure Webhook Settings</h4>
                  <p className="text-sm text-neutral-600">Enter your platform credentials and configure webhook endpoints</p>
                </div>
              </div>
              
              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">3</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Test & Activate</h4>
                  <p className="text-sm text-neutral-600">Test your webhook configuration and start receiving leads automatically</p>
                </div>
              </div>
            </div>
            
            <div className="mt-6 pt-4 border-t border-neutral-200">
              <button
                onClick={handleConfigureMetaWebhook}
                className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center"
              >
                <i className="fas fa-rocket mr-2"></i>
                Get Started with Meta Webhook
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Form Assignment Rules Section */}
      {showFormRules && metaWebhookConfigs.length > 0 && (
        <div className="mb-8">
          <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Form Assignment Rules</h2>
          <p className="text-neutral-600 mb-4">
            Set assignment rules for each Meta form. Leads from these forms will be automatically assigned to agents according to the selected rule.
          </p>
          
          {loadingForms ? (
            <div className="bg-white rounded-lg shadow-lg p-6 border border-neutral-200">
              <div className="animate-pulse">
                <div className="h-4 bg-neutral-200 rounded w-1/3 mb-4"></div>
                <div className="h-4 bg-neutral-200 rounded w-1/2"></div>
              </div>
            </div>
          ) : forms.length === 0 ? (
            <div className="bg-white rounded-lg shadow-lg p-6 text-center border border-neutral-200">
              <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <i className="fab fa-meta text-neutral-400 text-2xl"></i>
              </div>
              <h3 className="text-lg font-semibold text-neutral-900 mb-2">No Forms Found</h3>
              <p className="text-neutral-600 mb-6">
                Forms will appear here after they are synced from Meta. Click the button below to sync forms from your Meta account.
              </p>
              <button
                onClick={handleSyncForms}
                disabled={syncingForms}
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
            <div className="bg-white rounded-lg shadow-lg border border-neutral-200">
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
                            ) : form.rule_name ? (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
                                <i className="fas fa-link mr-1"></i>
                                {form.rule_name}
                              </span>
                            ) : null;
                          })()}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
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
                        {updatingRule === form.id && (
                          <i className="fas fa-spinner fa-spin text-primary"></i>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Webhook Security Information */}
      <div className="mb-8">
        <div className="bg-warning/10 border border-warning/20 rounded-lg p-6">
          <div className="flex items-start">
            <div className="w-12 h-12 bg-warning rounded-lg flex items-center justify-center mr-4 flex-shrink-0">
              <i className="fas fa-shield-alt text-white"></i>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-neutral-900 mb-2">Security & Privacy</h3>
              <p className="text-neutral-700 mb-3">
                All webhook communications are secured with industry-standard encryption and authentication methods.
              </p>
              <ul className="text-sm text-neutral-600 space-y-1">
                <li className="flex items-center">
                  <i className="fas fa-check text-success mr-2"></i>
                  HTTPS/TLS encryption for all data transmission
                </li>
                <li className="flex items-center">
                  <i className="fas fa-check text-success mr-2"></i>
                  Webhook signature verification
                </li>
                <li className="flex items-center">
                  <i className="fas fa-check text-success mr-2"></i>
                  Rate limiting and DDoS protection
                </li>
                <li className="flex items-center">
                  <i className="fas fa-check text-success mr-2"></i>
                  GDPR and privacy compliance
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

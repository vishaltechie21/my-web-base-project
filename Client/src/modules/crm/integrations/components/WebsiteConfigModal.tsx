import { useState, useEffect } from 'react';
import { WebsiteManagementService } from '@crm/inventory/api/websiteManagementService';
import { supabase } from '@core/supabase/client';
import { API_BASE_URL } from '@core/http/api';

interface AssignmentRule {
  id: string;
  rule_name: string;
  description: string;
  is_default: boolean;
  is_active: boolean;
  assignment_target?: 'lead' | 'job_application';
}

interface WebsiteConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  organizationToken: string;
  website?: {
    id: string;
    website_name: string;
    website_url: string;
    rule_id: string | null;
    source_type?: 'lead' | 'job_application';
  } | null;
}

type ScrapedField = {
  bestLabel: string;
  tag: string;
  type: string;
  name: string;
  id: string;
  placeholder: string;
  ariaLabel: string;
  labelText: string;
};

type ScrapeResult = {
  forms: Array<{
    index: number;
    id: string;
    name: string;
    method: string;
    action: string;
    fields: ScrapedField[];
  }>;
  unattachedFields: ScrapedField[];
};

export default function WebsiteConfigModal({
  isOpen,
  onClose,
  onSave,
  organizationToken,
  website
}: WebsiteConfigModalProps) {
  const [websiteName, setWebsiteName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [selectedRuleId, setSelectedRuleId] = useState<string>('');
  const [sourceType, setSourceType] = useState<'lead' | 'job_application'>('lead');
  const [rules, setRules] = useState<AssignmentRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkingFields, setCheckingFields] = useState(false);
  const [formFieldsError, setFormFieldsError] = useState<string | null>(null);
  const [formFieldsResult, setFormFieldsResult] = useState<ScrapeResult | null>(null);

  useEffect(() => {
    const loadRules = async () => {
      setLoading(true);
      try {
        // Get organization ID from token
        const { data: orgUser, error: orgError } = await supabase
          .from('users')
          .select('id')
          .eq('organization_token', organizationToken)
          .eq('role', 'organization')
          .single();

        if (orgError || !orgUser) {
          throw new Error('Organization not found');
        }

        const targetFilter = sourceType === 'job_application' ? 'job_application' : 'lead';

        let rulesData: AssignmentRule[] | null = null;
        let error: { code?: string; message?: string } | null = null;

        const withTarget = await supabase
          .from('assignment_rules')
          .select('id, rule_name, description, is_default, is_active, organization_id, assignment_target')
          .eq('organization_id', orgUser.id)
          .eq('is_active', true)
          .eq('assignment_target', targetFilter)
          .order('rule_name');

        rulesData = withTarget.data as AssignmentRule[] | null;
        error = withTarget.error;

        if (error?.code === '42703') {
          const fallback = await supabase
            .from('assignment_rules')
            .select('id, rule_name, description, is_default, is_active, organization_id')
            .eq('organization_id', orgUser.id)
            .eq('is_active', true)
            .order('rule_name');
          rulesData = (fallback.data || []).map((rule) => ({
            ...rule,
            assignment_target: 'lead' as const,
          }));
          error = fallback.error;
        }

        if (error) {
          console.error('Database error:', error);
          throw error;
        }

        setRules((rulesData || []).map(rule => ({
          ...rule,
          description: rule.description || '',
          is_default: !!rule.is_default,
          is_active: !!rule.is_active,
          assignment_target:
            rule.assignment_target === 'job_application' ? 'job_application' : 'lead',
        })));
      } catch (err) {
        console.error('Error loading rules:', err);
        setError(err instanceof Error ? err.message : 'Failed to load assignment rules');
      } finally {
        setLoading(false);
      }
    };

    if (isOpen) {
      loadRules();
      if (website) {
        setWebsiteName(website.website_name);
        setWebsiteUrl(website.website_url);
        setSelectedRuleId(website.rule_id || '');
        setSourceType(website.source_type || 'lead');
      } else {
        setWebsiteName('');
        setWebsiteUrl('');
        setSelectedRuleId('');
        setSourceType('lead');
      }
      setError(null);
      setFormFieldsResult(null);
      setFormFieldsError(null);
    }
  }, [isOpen, website, organizationToken, sourceType]);

  const handleCheckFields = async () => {
    const trimmed = websiteUrl.trim();
    if (!trimmed) {
      setFormFieldsError('Please enter a URL first');
      return;
    }
    if (!/^https?:\/\//i.test(trimmed)) {
      setFormFieldsError('Please enter a valid http(s) URL');
      return;
    }

    setCheckingFields(true);
    setFormFieldsError(null);
    setFormFieldsResult(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/tools/form-fields?url=${encodeURIComponent(trimmed)}`);
      if (!res.ok) {
        try {
          const body = await res.json();
          throw new Error(body?.error || `Request failed with status ${res.status}`);
        } catch (_) {
          throw new Error(`Request failed with status ${res.status}`);
        }
      }
      const data: ScrapeResult = await res.json();
      setFormFieldsResult(data);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error';
      setFormFieldsError(msg);
    } finally {
      setCheckingFields(false);
    }
  };

  // Map form fields to CRM lead fields
  const generatePayload = (): { json: string } => {
    if (!formFieldsResult) {
      return {
        json: '',
      };
    }

    // Collect all fields from all forms AND unattached fields
    const allFields: ScrapedField[] = [];
    if (formFieldsResult.forms && formFieldsResult.forms.length > 0) {
      formFieldsResult.forms.forEach((form) => {
        if (form.fields && form.fields.length > 0) {
          allFields.push(...form.fields);
        }
      });
    }
    if (formFieldsResult.unattachedFields && formFieldsResult.unattachedFields.length > 0) {
      allFields.push(...formFieldsResult.unattachedFields);
    }

    // If no fields at all, return empty
    if (allFields.length === 0) {
      return {
        json: '',
      };
    }

    // Smart field mapping based on field names/labels
    const fieldMapping: Record<string, string> = {}
    allFields.forEach((field) => {
      const lowerName = (field.name || '').toLowerCase();
      const lowerLabel = (field.bestLabel || '').toLowerCase();
      const lowerId = (field.id || '').toLowerCase();

      // Name mapping
      if (lowerName.includes('name') || lowerLabel.includes('name')) {
        if (lowerName.includes('first') || lowerLabel.includes('first')) {
          fieldMapping[field.name || field.id] = 'first_name';
        } else if (lowerName.includes('last') || lowerLabel.includes('last')) {
          fieldMapping[field.name || field.id] = 'last_name';
        } else {
          fieldMapping[field.name || field.id] = 'full_name';
        }
      }
      // Phone mapping
      else if (
        lowerName.includes('phone') ||
        lowerName.includes('mobile') ||
        lowerLabel.includes('phone') ||
        lowerLabel.includes('mobile') ||
        lowerId.includes('phone') ||
        lowerId.includes('mobile')
      ) {
        fieldMapping[field.name || field.id] = 'phone';
      }
      // Email mapping
      else if (
        lowerName.includes('email') ||
        lowerLabel.includes('email') ||
        lowerId.includes('email')
      ) {
        fieldMapping[field.name || field.id] = 'email';
      }
      // Message/Subject mapping
      else if (
        lowerName.includes('message') ||
        lowerLabel.includes('message') ||
        lowerLabel.includes('comment') ||
        field.tag === 'textarea'
      ) {
        fieldMapping[field.name || field.id] = 'message';
      } else if (
        lowerName.includes('subject') ||
        lowerLabel.includes('subject') ||
        lowerLabel.includes('topic')
      ) {
        fieldMapping[field.name || field.id] = 'subject';
      }
      // Company mapping
      else if (
        lowerName.includes('company') ||
        lowerLabel.includes('company') ||
        lowerLabel.includes('organization')
      ) {
        fieldMapping[field.name || field.id] = 'company';
      }
      // Location mapping
      else if (
        lowerName.includes('location') ||
        lowerName.includes('address') ||
        lowerLabel.includes('location') ||
        lowerLabel.includes('address')
      ) {
        fieldMapping[field.name || field.id] = 'location';
      }
      // City mapping
      else if (
        lowerName.includes('city') ||
        lowerLabel.includes('city')
      ) {
        fieldMapping[field.name || field.id] = 'city';
      }
      // Country mapping
      else if (
        lowerName.includes('country') ||
        lowerLabel.includes('country')
      ) {
        fieldMapping[field.name || field.id] = 'country';
      }
    });

    // Detect subsource from form names or URL patterns
    const detectSubsource = (): string => {
      // Check form names/ids for common patterns
      if (formFieldsResult.forms && formFieldsResult.forms.length > 0) {
        for (const form of formFieldsResult.forms) {
          const formName = (form.name || form.id || '').toLowerCase();
          const formAction = (form.action || '').toLowerCase();

          // Check for contact form patterns
          if (formName.includes('contact') || formAction.includes('contact')) {
            return 'Contact Us';
          }
          // Check for popup/modal patterns
          if (formName.includes('popup') || formName.includes('modal') || formName.includes('pop')) {
            return 'Popup';
          }
          // Check for site visit/booking patterns
          if (formName.includes('visit') || formName.includes('booking') || formName.includes('book')) {
            return 'Site Visit';
          }
          // Check for inquiry patterns
          if (formName.includes('inquiry') || formName.includes('enquiry')) {
            return 'Inquiry';
          }
          // Check for lead/gen patterns
          if (formName.includes('lead') || formName.includes('gen')) {
            return 'Lead Generation';
          }
        }
      }

      // Fallback: check URL pathname from the website URL
      try {
        const url = new URL(websiteUrl);
        const path = url.pathname.toLowerCase();
        if (path.includes('contact')) return 'Contact Us';
        if (path.includes('visit') || path.includes('booking') || path.includes('book')) return 'Site Visit';
        if (path.includes('inquiry') || path.includes('enquiry')) return 'Inquiry';
        if (path.includes('lead') || path.includes('gen')) return 'Lead Generation';
      } catch {
        // Invalid URL, use default
      }

      // Default subsource
      return 'Contact Us';
    };

    // Build payload object - start with form fields first
    const payloadObj: Record<string, string> = {};

    // Track used CRM field names to avoid duplicates
    const usedCrmFields = new Set<string>(['lead_source', 'website', 'web_page', 'subsource']);

    allFields.forEach((field) => {
      const fieldKey = field.name || field.id || '';
      if (!fieldKey || fieldKey.trim() === '') {
        // Skip fields without name or id
        return;
      }

      const mappedField = fieldMapping[fieldKey];
      if (mappedField && !usedCrmFields.has(mappedField)) {
        // Use mapped CRM field name
        payloadObj[mappedField] = `{{${fieldKey}}}`;
        usedCrmFields.add(mappedField);
      } else if (!mappedField) {
        // Add as custom field with original name (only if not already used)
        const finalKey = usedCrmFields.has(fieldKey) ? `${fieldKey}_custom` : fieldKey;
        payloadObj[finalKey] = `{{${fieldKey}}}`;
        usedCrmFields.add(finalKey);
      }
    });

    // Add always-included metadata fields at the bottom
    payloadObj.subsource = `"${detectSubsource()}"`;
    payloadObj.lead_source = 'Website';
    payloadObj.web_page = 'window.location.pathname + window.location.search';
    payloadObj.website = 'window.location.origin';

    // Generate JSON payload
    const jsonPayload = JSON.stringify(payloadObj, null, 2);

    return {
      json: jsonPayload,
    };
  };

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text).then(() => {
      // Show temporary success message
      const btn = document.getElementById(`copy-btn-${type}`);
      if (btn) {
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check mr-2"></i>Copied!';
        btn.classList.add('bg-success');
        setTimeout(() => {
          btn.innerHTML = originalText;
          btn.classList.remove('bg-success');
        }, 2000);
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!websiteName.trim()) {
      setError('Website name is required');
      return;
    }

    if (!websiteUrl.trim()) {
      setError('Website URL is required');
      return;
    }

    setLoading(true);

    try {
      if (website) {
        // Update existing website
        await WebsiteManagementService.updateWebsite(
          organizationToken,
          website.id,
          {
            website_name: websiteName.trim(),
            website_url: websiteUrl.trim(),
            rule_id: selectedRuleId || null,
            source_type: sourceType,
          }
        );
      } else {
        // Create new website
        await WebsiteManagementService.createWebsite(organizationToken, {
          website_name: websiteName.trim(),
          website_url: websiteUrl.trim(),
          rule_id: selectedRuleId || null,
          source_type: sourceType,
        });
      }

      onSave();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save website configuration');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        
        <div className="bg-primary text-white p-6 rounded-t-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <i className="fas fa-globe text-2xl mr-3"></i>
              <h2 className="text-2xl font-bold">
                {website ? 'Edit Website Configuration' : 'Configure Website'}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-200 transition-colors"
              disabled={loading}
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <form onSubmit={handleSubmit} className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-error-light border border-error rounded text-error text-sm">
              <i className="fas fa-exclamation-triangle mr-2"></i>
              {error}
            </div>
          )}

          
          <div className="mb-4">
            <label htmlFor="website-name" className="block text-sm font-medium text-neutral-700 mb-2">
              Website Name <span className="text-error">*</span>
            </label>
            <input
              id="website-name"
              type="text"
              value={websiteName}
              onChange={(e) => setWebsiteName(e.target.value)}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="e.g., Main Website"
              required
              disabled={loading}
            />
          </div>

          
          <div className="mb-4">
            <label htmlFor="website-url" className="block text-sm font-medium text-neutral-700 mb-2">
              Website URL <span className="text-error">*</span>
            </label>
            <div className="flex gap-2">
              <input
                id="website-url"
                type="text"
                value={websiteUrl}
                onChange={(e) => {
                  setWebsiteUrl(e.target.value);
                  setFormFieldsResult(null);
                  setFormFieldsError(null);
                }}
                className="flex-1 px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="e.g., example.com/contact or example.com/"
                required
                disabled={loading}
              />
              <button
                type="button"
                onClick={handleCheckFields}
                disabled={loading || checkingFields || !websiteUrl.trim()}
                className="px-4 py-2 bg-info text-white rounded-lg hover:bg-info-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {checkingFields ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Checking...
                  </>
                ) : (
                  <>
                    <i className="fas fa-search mr-2"></i>
                    Check Fields
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              Enter the full URL or path where leads originate from
            </p>

            
            {formFieldsError && (
              <div className="mt-3 p-3 bg-error-light border border-error rounded text-error text-sm">
                <i className="fas fa-exclamation-triangle mr-2"></i>
                {formFieldsError}
              </div>
            )}

            {formFieldsResult && (() => {
              const payloads = generatePayload();
              return (
                <div className="mt-3 space-y-4">
                  
                  <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-lg">
                    <h3 className="text-sm font-semibold text-neutral-900 mb-3 flex items-center">
                      <i className="fas fa-code w-4 h-4 mr-2 text-neutral-600"></i>
                      Integration Payloads (Copy & Share with Developer)
                    </h3>
                    <p className="text-xs text-neutral-600 mb-4">
                      Copy these payloads and send them to your developer to integrate into your website form submission.
                    </p>

                    
                    <div className="mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-medium text-neutral-700">JSON Payload</label>
                        {payloads.json && (
                          <button
                            id="copy-btn-json"
                            onClick={() => copyToClipboard(payloads.json, 'json')}
                            className="px-3 py-1 text-xs bg-primary text-white rounded hover:bg-primary-dark transition-colors flex items-center"
                          >
                            <i className="fas fa-copy mr-1"></i>
                            Copy
                          </button>
                        )}
                      </div>
                      {payloads.json ? (
                        <pre className="bg-neutral-900 text-neutral-100 p-3 rounded text-xs overflow-x-auto max-h-40 overflow-y-auto">
                          <code>{payloads.json}</code>
                        </pre>
                      ) : (
                        <div className="bg-neutral-200 p-3 rounded text-xs text-neutral-600">
                          No fields detected. Please ensure the form fields have 'name' or 'id' attributes.
                        </div>
                      )}
                    </div>

                    <div className="mt-4 p-3 bg-info/10 border border-info/20 rounded text-xs text-neutral-700">
                      <i className="fas fa-info-circle mr-2 text-info"></i>
                      <strong>Note:</strong>
                      <ul className="mt-2 ml-4 list-disc space-y-1">
                        <li>Replace <code className="bg-neutral-200 px-1 rounded">{'{{fieldName}}'}</code> placeholders with actual form field values.</li>
                        <li><code className="bg-neutral-200 px-1 rounded">website</code> and <code className="bg-neutral-200 px-1 rounded">web_page</code> contain JavaScript expressions - evaluate them in your code (e.g., <code className="bg-neutral-200 px-1 rounded">website: window.location.origin</code>).</li>
                        <li><code className="bg-neutral-200 px-1 rounded">subsource</code> is automatically detected from form name/URL. Modify as needed.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Source Type Dropdown */}
          <div className="mb-4">
            <label htmlFor="source-type" className="block text-sm font-medium text-neutral-700 mb-2">
              Source Type
            </label>
            <select
              id="source-type"
              value={sourceType}
              onChange={(e) => {
                setSourceType(e.target.value as 'lead' | 'job_application');
                setSelectedRuleId('');
              }}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              disabled={loading}
            >
              <option value="lead">Lead (CRM Lead Pipeline)</option>
              <option value="job_application">Job Application (HRMS Recruitment)</option>
            </select>
            <p className="mt-1 text-sm text-neutral-500">
              {sourceType === 'lead'
                ? 'Form submissions from this website will create CRM leads'
                : 'Form submissions from this website will create job applications in the HRMS recruitment'
              }
            </p>
            {sourceType === 'job_application' && (
              <div className="mt-2 p-3 bg-info/10 border border-info/20 rounded-lg text-xs text-neutral-700">
                <i className="fas fa-info-circle mr-1.5 text-info"></i>
                <strong>Job Application Mode:</strong> Incoming submissions will be treated as job applications, auto-assigned to HR users with the <strong>Recruitment</strong> permission, and appear in the HRMS Recruitment → Job Applications dashboard.
              </div>
            )}
          </div>

          
          <div className="mb-6">
            <label htmlFor="rule-select" className="block text-sm font-medium text-neutral-700 mb-2">
              Assignment Rule
            </label>
            <select
              id="rule-select"
              value={selectedRuleId}
              onChange={(e) => setSelectedRuleId(e.target.value)}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              disabled={loading}
            >
              <option value="">No Rule (Manual Assignment)</option>
              {rules.map((rule) => (
                <option key={rule.id} value={rule.id}>
                  {rule.rule_name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-sm text-neutral-500">
              Select an assignment rule to automatically assign leads from this website
            </p>
          </div>

          
          <div className="flex space-x-3 pt-4 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-neutral-300 rounded-lg text-neutral-700 hover:bg-neutral-50 transition-colors"
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              disabled={loading}
            >
              {loading ? (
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
          </div>
        </form>
      </div>
    </div>
  );
}

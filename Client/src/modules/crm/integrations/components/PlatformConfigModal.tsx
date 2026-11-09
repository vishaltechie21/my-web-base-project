import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@core/supabase/client';
import { API_BASE_URL } from '@core/http/api';
import Swal from 'sweetalert2';
import { useProfile } from '@shared/hooks/useProfile';
import { RuleManagementService } from '@crm/integrations/api/ruleManagementService';

interface AssignmentRule {
  id: string;
  rule_name: string;
  description: string;
  is_default: boolean;
  is_active: boolean;
}

interface PlatformConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  organizationToken: string;
  platformName: 'Housing.com' | '99acres' | 'NoBroker' | 'MagicBricks';
  platform?: {
    id: string;
    platform_name: string;
    platform_url: string;
    rule_id: string | null;
    encryption_key: string;
    profile_id: string;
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

export default function PlatformConfigModal({
  isOpen,
  onClose,
  onSave,
  organizationToken,
  platformName,
  platform
}: PlatformConfigModalProps) {
  const { data: profile } = useProfile();
  const [platformNameValue, setPlatformNameValue] = useState<string>(platformName);
  const [platformUrl, setPlatformUrl] = useState('');
  const [encryptionKey, setEncryptionKey] = useState('');
  const [profileId, setProfileId] = useState('');
  const [selectedRuleId, setSelectedRuleId] = useState<string>('');
  const [rules, setRules] = useState<AssignmentRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingFields, setCheckingFields] = useState(false);
  const [formFieldsError, setFormFieldsError] = useState<string | null>(null);
  const [formFieldsResult, setFormFieldsResult] = useState<ScrapeResult | null>(null);

  // Helper function to mask URL (show first 15 and last 15 chars)
  const maskUrl = (url: string): string => {
    if (!url || url.length <= 30) return url;
    const start = url.substring(0, 15);
    const end = url.substring(url.length - 15);
    return `${start}${'*'.repeat(20)}${end}`;
  };

  useEffect(() => {
    const loadRules = async () => {
      // Get organization ID from profile
      const organizationId = profile?.role === 'organization' ? profile.id : profile?.organization_id;

      if (!organizationId) {
        setRulesLoading(false);
        return;
      }

      try {
        setRulesLoading(true);
        // Use RuleManagementService to get rules (includes active filtering)
        const rulesData = await RuleManagementService.getOrganizationRules(organizationId);
        // Filter to only show active rules
        const activeRules = rulesData.filter(rule => rule.is_active !== false);
        setRules(activeRules);
      } catch (err) {
        console.error('Error loading rules:', err);
        setError(err instanceof Error ? err.message : 'Failed to load assignment rules');
      } finally {
        setRulesLoading(false);
      }
    };

    if (isOpen) {
      if (profile?.organization_id) {
        loadRules();
      }
      if (platform) {
        setPlatformNameValue(platform.platform_name);
        setPlatformUrl(platform.platform_url);
        setSelectedRuleId(platform.rule_id || '');
        setEncryptionKey(platform.encryption_key || '');
        setProfileId(platform.profile_id || '');
      } else {
        setPlatformNameValue(platformName);
        setPlatformUrl(platformName === 'Housing.com' ? 'https://pahal.housing.com/api/v0/get-builder-leads' : '');
        setSelectedRuleId('');
        setEncryptionKey('');
        setProfileId('');
      }
      setError(null);
      setFormFieldsResult(null);
      setFormFieldsError(null);
    }
  }, [isOpen, platform, platformName, profile]);

  const handleEscape = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  }, [onClose]);

  const handleCheckFields = async () => {
    const trimmed = platformUrl.trim();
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

      // Fallback: check URL pathname from the platform URL
      try {
        const url = new URL(platformUrl);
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
    payloadObj.lead_source = platformName;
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

    if (!platformNameValue.trim()) {
      setError('Platform name is required');
      return;
    }

    if (!platformUrl.trim()) {
      setError('Platform URL is required');
      return;
    }

    // Get organization ID
    const organizationId = profile?.role === 'organization' ? profile.id : profile?.organization_id;
    if (!organizationId) {
      setError('Organization ID not found. Please refresh the page and try again.');
      return;
    }

    setLoading(true);

    try {
      const configData = {
        platform_name: platformNameValue.trim(),
        platform_url: platformUrl.trim(),
        rule_id: selectedRuleId || null,
        organization_id: organizationId,
        organization_token: organizationToken,
        encryption_key: encryptionKey.trim(),
        profile_id: profileId.trim(),
        updated_at: new Date().toISOString(),
      };

      // Trigger retroactive assignment for Housing.com if rule is selected
      // We do this concurrently with the DB update/UI feedback
      if (platformNameValue === 'Housing.com' && selectedRuleId && organizationId) {
        fetch(`${API_BASE_URL}/api/housing/apply-rule`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationId,
            ruleId: selectedRuleId
          })
        })
          .then(res => res.json())
          .then(_data => {
            // Response processed - retroactive assignment triggered
          })
          .catch(err => {
            console.error('Error triggering retroactive assignment:', err);
          });
      }

      if (platform) {
        // Update existing configuration
        const updateData = {
          platform_name: configData.platform_name,
          platform_url: configData.platform_url,
          rule_id: configData.rule_id,
          organization_token: configData.organization_token,
          encryption_key: configData.encryption_key,
          profile_id: configData.profile_id,
          updated_at: configData.updated_at,
        };

        const { error: updateError } = await supabase
          .from('housing_configs')
          .update(updateData)
          .eq('id', platform.id);

        if (updateError) throw updateError;

        await Swal.fire({
          title: 'Configuration Updated!',
          text: `${platformName} configuration has been updated successfully.`,
          icon: 'success',
          confirmButtonText: 'OK',
          confirmButtonColor: '#2d65bc',
        });
      } else {
        // Create new configuration
        // For new configs, encryption_key and profile_id are required
        // These should be provided separately or via a different flow
        // For now, we'll create with empty values and user can update later
        const insertData = {
          platform_name: configData.platform_name,
          platform_url: configData.platform_url,
          rule_id: configData.rule_id,
          organization_id: configData.organization_id,
          organization_token: configData.organization_token,
          encryption_key: configData.encryption_key,
          profile_id: configData.profile_id,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: configData.updated_at,
        };

        const { error: insertError } = await supabase
          .from('housing_configs')
          .insert(insertData);

        if (insertError) throw insertError;

        await Swal.fire({
          title: 'Configuration Created!',
          text: `${platformName} configuration has been created. Please add Encryption Key and Profile ID to complete the setup.`,
          icon: 'success',
          confirmButtonText: 'OK',
          confirmButtonColor: '#2d65bc',
        });
      }

      // Call onSave callback to refresh data
      onSave();
      onClose();
    } catch (err) {
      console.error('Error saving platform configuration:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to save platform configuration';
      setError(errorMessage);

      await Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK',
        confirmButtonColor: '#2d65bc',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      // Prevent body scroll when modal is open
      document.body.style.overflow = 'hidden';
      return () => {
        document.removeEventListener('keydown', handleEscape);
        document.body.style.overflow = 'unset';
      };
    }
  }, [isOpen, handleEscape]);

  if (!isOpen) return null;

  const platformIcon = platformName === 'Housing.com'
    ? 'housing-logo'
    : platformName === '99acres'
      ? '99acres-logo'
      : 'fas fa-building';

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[1050] p-4">
      
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      
      <div className="relative bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        
        <div className="bg-primary text-white p-6 rounded-t-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              {platformIcon === 'housing-logo' ? (
                <img src="/housing-logo.png" alt="Housing.com" className="w-8 h-8 mr-3 object-contain" />
              ) : platformIcon === '99acres-logo' ? (
                <img src="/99acres-logo.png" alt="99acres" className="w-8 h-8 mr-3 object-contain" />
              ) : (
                <i className={`${platformIcon} text-2xl mr-3`}></i>
              )}
              <h2 className="text-2xl font-bold">
                {platform ? `Edit ${platformName} Configuration` : `Configure ${platformName}`}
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
            <label htmlFor="platform-name" className="block text-sm font-medium text-neutral-700 mb-2">
              Platform Name <span className="text-error">*</span>
            </label>
            <input
              id="platform-name"
              type="text"
              value={platformNameValue}
              onChange={(e) => setPlatformNameValue(e.target.value)}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-neutral-100 cursor-not-allowed"
              placeholder={`e.g., ${platformName}`}
              required
              disabled={true}
              readOnly
            />
          </div>

          
          <div className="mb-4">
            <div className="hidden">
              <label htmlFor="platform-url" className="block text-sm font-medium text-neutral-700 mb-2">
                Platform URL <span className="text-error">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="platform-url"
                  type="text"
                  value={(platformName === 'Housing.com' && !!platform) ? maskUrl(platformUrl) : platformUrl}
                  onChange={(e) => {
                    setPlatformUrl(e.target.value);
                    setFormFieldsResult(null);
                    setFormFieldsError(null);
                  }}
                  className="flex-1 px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="e.g., example.com/contact or example.com/"
                  disabled={loading || (platformName === 'Housing.com' && !!platform)}
                  readOnly={platformName === 'Housing.com' && !!platform}
                />
                {platformName !== 'Housing.com' && (
                  <button
                    type="button"
                    onClick={handleCheckFields}
                    disabled={loading || checkingFields || !platformUrl.trim()}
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
                )}
              </div>
              <p className="mt-1 text-sm text-neutral-500">
                Enter the full URL or path where leads originate from
              </p>
            </div>

            
            {platformName === 'Housing.com' && (
              <div className="bg-primary-50 p-4 rounded-lg mt-4 mb-2 border border-primary-100">
                <h3 className="text-sm font-semibold text-primary-dark mb-4 border-b border-primary-200 pb-2">
                  API Credentials
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  
                  <div>
                    <label htmlFor="profile-id" className="block text-sm font-medium text-neutral-700 mb-2">
                      Profile ID <span className="text-error">*</span>
                    </label>
                    <input
                      id="profile-id"
                      type="password"
                      value={profileId}
                      onChange={(e) => setProfileId(e.target.value)}
                      className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="e.g., your-profile-id"
                      required={platformName === 'Housing.com'}
                      disabled={loading || (platformName === 'Housing.com' && !!platform)}
                      readOnly={platformName === 'Housing.com' && !!platform}
                      autoComplete="off"
                    />
                  </div>

                  
                  <div>
                    <label htmlFor="encryption-key" className="block text-sm font-medium text-neutral-700 mb-2">
                      Encryption Key <span className="text-error">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="encryption-key"
                        type="password"
                        value={encryptionKey}
                        onChange={(e) => setEncryptionKey(e.target.value)}
                        className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                        placeholder="e.g., your-encryption-key"
                        required={platformName === 'Housing.com'}
                        disabled={loading || (platformName === 'Housing.com' && !!platform)}
                        readOnly={platformName === 'Housing.com' && !!platform}
                      />
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs text-neutral-600">
                  <i className="fas fa-info-circle mr-1"></i>
                  These credentials are provided by Housing.com and are required to fetch leads via their API.
                </p>
              </div>
            )}

            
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
                      Copy these payloads and send them to your developer to integrate into your platform form submission.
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

          
          <div className="mb-6">
            <label htmlFor="rule-select" className="block text-sm font-medium text-neutral-700 mb-2">
              Assignment Rule
            </label>
            <select
              id="rule-select"
              value={selectedRuleId}
              onChange={(e) => setSelectedRuleId(e.target.value)}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              disabled={loading || rulesLoading}
            >
              <option value="">No Rule (Manual Assignment)</option>
              {rulesLoading ? (
                <option disabled>Loading rules...</option>
              ) : (
                rules.map((rule) => (
                  <option key={rule.id} value={rule.id}>
                    {rule.rule_name}
                  </option>
                ))
              )}
            </select>
            <p className="mt-1 text-sm text-neutral-500">
              Select an assignment rule to automatically assign leads from this platform
            </p>
          </div>

          
          {platformName === 'Housing.com' && (
            <div className="mb-6 p-4 bg-success/10 border border-success/20 rounded-lg">
              <div className="flex items-start">
                <i className="fas fa-shield-alt text-success text-lg mr-3 mt-0.5"></i>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-neutral-900 mb-2">
                    Duplicate Prevention Enabled
                  </h3>
                  <p className="text-xs text-neutral-700 mb-3">
                    The system automatically prevents duplicate leads from Housing.com using multiple detection methods:
                  </p>
                  <ul className="text-xs text-neutral-700 space-y-1.5 mb-3 ml-4">
                    <li className="flex items-start">
                      <i className="fas fa-check-circle text-success mr-2 mt-0.5 text-xs"></i>
                      <span><strong>Housing.com Lead ID:</strong> Primary duplicate detection method</span>
                    </li>
                    <li className="flex items-start">
                      <i className="fas fa-check-circle text-success mr-2 mt-0.5 text-xs"></i>
                      <span><strong>Phone Number:</strong> Checks for same phone within same organization (last 90 days)</span>
                    </li>
                    <li className="flex items-start">
                      <i className="fas fa-check-circle text-success mr-2 mt-0.5 text-xs"></i>
                      <span><strong>Email Address:</strong> Checks for same email within same organization (last 90 days)</span>
                    </li>
                  </ul>
                  <div className="mt-3 pt-3 border-t border-success/20">
                    <p className="text-xs text-neutral-600">
                      <i className="fas fa-info-circle mr-1.5 text-info"></i>
                      <strong>Note:</strong> Leads are fetched from 48-96 hours ago (older than 48 hours). Duplicate checks are scoped to your organization to avoid false positives.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          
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
                  Sync Forms
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

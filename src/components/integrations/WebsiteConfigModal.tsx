import { useState, useEffect } from 'react';
import { WebsiteManagementService } from '../../services/websiteManagementService';
import { supabase } from '../../../supabase/lib/supabase';
import type { Database } from '../../../supabase/types/database.types';

interface AssignmentRule {
  id: string;
  rule_name: string;
  description: string;
  is_default: boolean;
  is_active: boolean;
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
  } | null;
}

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
  const [rules, setRules] = useState<AssignmentRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadRules();
      if (website) {
        setWebsiteName(website.website_name);
        setWebsiteUrl(website.website_url);
        setSelectedRuleId(website.rule_id || '');
      } else {
        setWebsiteName('');
        setWebsiteUrl('');
        setSelectedRuleId('');
      }
      setError(null);
    }
  }, [isOpen, website]);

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

      console.log('Loading rules for organization ID:', orgUser.id);

      // Load only active rules for this specific organization
      const { data: rulesData, error } = await supabase
        .from('assignment_rules')
        .select('id, rule_name, description, is_default, is_active, organization_id')
        .eq('organization_id', orgUser.id)  // CRITICAL: Filter by organization ID
        .eq('is_active', true)               // Only active rules
        .order('rule_name');

      if (error) {
        console.error('Database error:', error);
        throw error;
      }
      
      console.log(`Loaded ${rulesData?.length || 0} rules for organization ${orgUser.id}`);
      console.log('Rules:', rulesData);
      
      setRules(rulesData || []);
    } catch (err) {
      console.error('Error loading rules:', err);
      setError(err instanceof Error ? err.message : 'Failed to load assignment rules');
    } finally {
      setLoading(false);
    }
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
          }
        );
      } else {
        // Create new website
        await WebsiteManagementService.createWebsite(organizationToken, {
          website_name: websiteName.trim(),
          website_url: websiteUrl.trim(),
          rule_id: selectedRuleId || null,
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

  const handleEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  };

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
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

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-error-light border border-error rounded text-error text-sm">
              <i className="fas fa-exclamation-triangle mr-2"></i>
              {error}
            </div>
          )}

          {/* Website Name */}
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

          {/* Website URL */}
          <div className="mb-4">
            <label htmlFor="website-url" className="block text-sm font-medium text-neutral-700 mb-2">
              Website URL <span className="text-error">*</span>
            </label>
            <input
              id="website-url"
              type="text"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="e.g., example.com/contact or example.com/"
              required
              disabled={loading}
            />
            <p className="mt-1 text-sm text-neutral-500">
              Enter the full URL or path where leads originate from
            </p>
          </div>

          {/* Assignment Rule */}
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

          {/* Actions */}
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

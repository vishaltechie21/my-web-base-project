import { useState, useEffect } from 'react';
import { RuleManagementService } from '@crm/integrations/api/ruleManagementService';
import { useProfile } from '@shared/hooks/useProfile';
import Swal from 'sweetalert2';
import { Button, Modal } from '@shared/components/ui';

interface AssignmentRule {
  id: string;
  rule_name: string;
  description: string;
  is_default: boolean;
  is_active: boolean;
  assignment_rule_agents: Array<{
    id: string;
    agent_id: string;
    is_active: boolean;
    assignment_order: number;
    users: {
      id: string;
      name: string;
      email: string;
      role: string;
      status: string;
    };
  }>;
}

interface RuleSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRuleSelected: (ruleId: string) => void;
  platformName: string;
  platformIcon: string;
}

export default function RuleSelectionModal({
  isOpen,
  onClose,
  onRuleSelected,
  platformName,
  platformIcon
}: RuleSelectionModalProps) {
  const { data: profile } = useProfile();
  const [rules, setRules] = useState<AssignmentRule[]>([]);
  const [selectedRuleId, setSelectedRuleId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [rulesLoading, setRulesLoading] = useState(true);

  useEffect(() => {
    const fetchRules = async () => {
      if (!profile?.organization_id) return;

      try {
        setRulesLoading(true);
        const rulesData = await RuleManagementService.getOrganizationRules(profile.organization_id);
        setRules(rulesData);
      } catch (error) {
        console.error('Error fetching rules:', error);
        await Swal.fire({
          title: 'Error!',
          text: 'Failed to load assignment rules',
          icon: 'error',
          confirmButtonText: 'OK'
        });
      } finally {
        setRulesLoading(false);
      }
    };

    if (isOpen && profile?.organization_id) {
      fetchRules();
    }
  }, [isOpen, profile]);

  const handleRuleSelect = (ruleId: string) => {
    setSelectedRuleId(ruleId);
  };

  const handleConfirm = async () => {
    setLoading(true);
    try {
      onRuleSelected(selectedRuleId || ''); // Allow empty string for skip
      onClose();
    } catch (error) {
      console.error('Error confirming rule selection:', error);
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to proceed with connection',
        icon: 'error',
        confirmButtonText: 'OK'
      });
    } finally {
      setLoading(false);
    }
  };

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          {platformIcon === 'google-ads-logo' && <img src="/google-ads-logo.png" alt="Google Ads" className="h-6 w-6 object-contain" />}
          {platformIcon === 'meta-ads-logo' && <img src="/meta-ads-logo.png" alt="Meta Ads" className="h-6 w-6 object-contain" />}
          {platformIcon === 'housing-logo' && <img src="/housing-logo.png" alt="Housing.com" className="h-6 w-6 object-contain" />}
          {!platformIcon.endsWith('-logo') && <i className={`${platformIcon} text-primary`} aria-hidden />}
          Connect {platformName}
        </span>
      }
      subtitle="Choose lead assignment method"
      size="md"
     footer={
<div className="flex flex-wrap items-center justify-between gap-2">
  <div className="text-sm text-neutral-600 flex items-center">
    <i className="fas fa-info-circle mr-2 text-neutral-400"></i>
    <span>Selected method will be applied to all leads from {platformName}</span>
  </div>
  <div className="ml-auto flex gap-2">
    <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
      Cancel
    </Button>
    <Button
      type="button"
      onClick={handleConfirm}
      disabled={loading}
      size="sm"
    >
      {loading ? (
        <>
          <i className="fas fa-spinner fa-spin mr-2"></i>
          Connecting...
        </>
      ) : (
        <>
          <i className="fas fa-link mr-2"></i>
          {selectedRuleId ? `Connect ${platformName}` : `Connect ${platformName} (Skip Rules)`}
        </>
      )}
    </Button>
  </div>
</div>
}
>
      <div>
        <div className="space-y-6">
            
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-neutral-900">Assignment Method</h3>
              <span className="text-sm text-neutral-500">Optional</span>
            </div>

            {rulesLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                <span className="ml-3 text-neutral-600 text-sm">Loading rules...</span>
              </div>
            ) : (
              <div className="space-y-3">
                {rules.length === 0 ? (
                  <div className="text-center py-8 px-4">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-neutral-100 rounded-full mb-4">
                      <i className="fas fa-sitemap text-neutral-400 text-2xl"></i>
                    </div>
                    <h4 className="text-lg font-semibold text-neutral-900 mb-2">No Rules Available</h4>
                    <p className="text-neutral-600 mb-6 text-sm leading-relaxed">
                      Create assignment rules to automatically distribute leads to your team members.
                    </p>
                    <Button
                      size="sm"
                      icon="fas fa-plus"
                      onClick={() => {
                        onClose();
                        window.location.href = '/lead-management';
                      }}
                    >
                      Create Rules
                    </Button>
                  </div>
                ) : (
                  <>
                      
                    <div
                      className={`p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${selectedRuleId === ''
                        ? 'border-primary bg-primary-50'
                        : 'border-neutral-200 hover:bg-neutral-50 hover:border-primary-200'
                        }`}
                      onClick={() => handleRuleSelect('')}
                    >
                      <div className="flex items-start space-x-3">
                        <div className={`mt-1 h-4 w-4 rounded-full border-2 flex items-center justify-center ${selectedRuleId === '' ? 'border-primary bg-primary' : 'border-neutral-300'
                          }`}>
                          {selectedRuleId === '' && <div className="h-2 w-2 bg-white rounded-full"></div>}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <h4 className="font-semibold text-neutral-900">Manual Assignment</h4>
                            <span className="px-2 py-1 rounded-full text-xs font-medium bg-neutral-100 text-neutral-600">
                              Skip Rules
                            </span>
                          </div>
                          <p className="text-sm text-neutral-600 mb-2">
                            Leads will not be automatically assigned to agents
                          </p>
                          <div className="flex items-center text-xs text-neutral-500">
                            <i className="fas fa-hand-paper mr-2"></i>
                            <span>Assign leads manually from the leads page</span>
                          </div>
                        </div>
                      </div>
                    </div>

                      
                    {rules.map((rule) => (
                      <div
                        key={rule.id}
                        className={`p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${selectedRuleId === rule.id
                          ? 'border-primary bg-primary-50'
                          : 'border-neutral-200 hover:bg-neutral-50 hover:border-primary-200'
                          }`}
                        onClick={() => handleRuleSelect(rule.id)}
                      >
                        <div className="flex items-start space-x-3">
                          <div className={`mt-1 h-4 w-4 rounded-full border-2 flex items-center justify-center ${selectedRuleId === rule.id ? 'border-primary bg-primary' : 'border-neutral-300'
                            }`}>
                            {selectedRuleId === rule.id && <div className="h-2 w-2 bg-white rounded-full"></div>}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-1">
                              <h4 className="font-semibold text-neutral-900">{rule.rule_name}</h4>
                              <span className={`px-2 py-1 rounded-full text-xs font-medium ${rule.is_default
                                ? 'bg-warning text-white'
                                : 'bg-primary text-white'
                                }`}>
                                {rule.is_default ? 'Default' : 'Custom'}
                              </span>
                            </div>
                            <p className="text-sm text-neutral-600 mb-2">{rule.description}</p>
                            <div className="flex items-center text-xs text-neutral-500">
                              <i className="fas fa-users mr-2"></i>
                              <span>
                                {rule.assignment_rule_agents.length} agent{rule.assignment_rule_agents.length !== 1 ? 's' : ''}
                                {rule.assignment_rule_agents.length > 0 && (
                                  <> • {rule.assignment_rule_agents.slice(0, 2).map(agent => agent.users.name).join(', ')}
                                    {rule.assignment_rule_agents.length > 2 && ` +${rule.assignment_rule_agents.length - 2} more`}</>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      
    </Modal>
  );
}

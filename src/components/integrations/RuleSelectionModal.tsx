import React, { useState, useEffect } from 'react';
import { RuleManagementService } from '../../services/ruleManagementService';
import { useProfile } from '../../hooks/useProfile';
import Swal from 'sweetalert2';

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
    if (isOpen && profile?.organization_id) {
      fetchRules();
    }
  }, [isOpen, profile]);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-hidden transform transition-all">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-primary to-primary-light px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white bg-opacity-20">
                <i className={`${platformIcon} text-white text-xl`}></i>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-bold text-white">
                  Connect {platformName}
                </h2>
                <p className="text-primary-light text-sm mt-0.5">
                  Choose lead assignment method
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white bg-opacity-20 text-white hover:bg-opacity-30 transition-all duration-200 hover:scale-105 flex-shrink-0 cursor-pointer"
              aria-label="Close modal"
            >
              <i className="fas fa-times text-sm"></i>
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(85vh-180px)]">
          <div className="space-y-6">
            {/* Rules Selection */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-neutral-900">Assignment Method</h3>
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
                      <button
                        onClick={() => {
                          onClose();
                          window.location.href = '/lead-management';
                        }}
                        className="inline-flex items-center px-4 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary-dark transition-colors cursor-pointer text-sm"
                      >
                        <i className="fas fa-plus mr-2"></i>
                        Create Rules
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Skip Option */}
                      <div 
                        className={`p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                          selectedRuleId === ''
                            ? 'border-primary bg-primary-50'
                            : 'border-neutral-200 hover:bg-neutral-50 hover:border-primary-200'
                        }`}
                        onClick={() => handleRuleSelect('')}
                      >
                        <div className="flex items-start space-x-3">
                          <div className={`mt-1 h-4 w-4 rounded-full border-2 flex items-center justify-center ${
                            selectedRuleId === '' ? 'border-primary bg-primary' : 'border-neutral-300'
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

                      {/* Rule Options */}
                      {rules.map((rule) => (
                        <div 
                          key={rule.id} 
                          className={`p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                            selectedRuleId === rule.id
                              ? 'border-primary bg-primary-50'
                              : 'border-neutral-200 hover:bg-neutral-50 hover:border-primary-200'
                          }`}
                          onClick={() => handleRuleSelect(rule.id)}
                        >
                          <div className="flex items-start space-x-3">
                            <div className={`mt-1 h-4 w-4 rounded-full border-2 flex items-center justify-center ${
                              selectedRuleId === rule.id ? 'border-primary bg-primary' : 'border-neutral-300'
                            }`}>
                              {selectedRuleId === rule.id && <div className="h-2 w-2 bg-white rounded-full"></div>}
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center justify-between mb-1">
                                <h4 className="font-semibold text-neutral-900">{rule.rule_name}</h4>
                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                  rule.is_default
                                    ? 'bg-warning-light text-warning-dark'
                                    : 'bg-primary-light text-primary-dark'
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

            {/* Assignment Method Info */}
            {rules.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0">
                    <i className="fas fa-info-circle text-blue-600 text-sm mt-0.5"></i>
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-blue-900 mb-2">Round Robin Assignment</h4>
                    <div className="text-xs text-blue-800 space-y-1">
                      <div className="flex items-center">
                        <i className="fas fa-sync-alt mr-2 w-3"></i>
                        <span>Leads distributed evenly among selected agents</span>
                      </div>
                      <div className="flex items-center">
                        <i className="fas fa-clock mr-2 w-3"></i>
                        <span>Order tracking ensures fair distribution over time</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="bg-neutral-50 px-6 py-4 border-t border-neutral-200">
          <div className="flex items-center justify-between">
            <div className="text-sm text-neutral-600 flex items-center">
              <i className="fas fa-info-circle mr-2 text-neutral-400"></i>
              <span>Selected method will be applied to all leads from {platformName}</span>
            </div>
            <div className="flex space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 hover:border-neutral-400 transition-all duration-200"
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={loading}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${
                  selectedRuleId 
                    ? 'text-white bg-primary hover:bg-primary-dark shadow-md hover:shadow-lg' 
                    : 'text-primary bg-white border border-primary hover:bg-primary-50 hover:border-primary-dark hover:text-primary-dark'
                } ${loading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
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
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

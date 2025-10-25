import React, { useState, useEffect } from 'react';
import { RuleManagementService } from '../../services/ruleManagementService';
import { useProfile } from '../../hooks/useProfile';
import type { AssignmentRule, AssignmentMethod, Manager, Agent } from '../../types/assignment';
import Swal from 'sweetalert2';

interface CreateEditRuleModalProps {
  rule: AssignmentRule | null;
  onClose: () => void;
}

export default function CreateEditRuleModal({ rule, onClose }: CreateEditRuleModalProps) {
  const { data: profile } = useProfile();
  const [formData, setFormData] = useState({
    rule_name: '',
    description: '',
    assignment_method: 'round_robin' as AssignmentMethod
  });
  const [availableAgents, setAvailableAgents] = useState<any[]>([]);
  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [availableManagers, setAvailableManagers] = useState<Manager[]>([]);
  const [selectedManagers, setSelectedManagers] = useState<string[]>([]);
  const [availableIndividualAgents, setAvailableIndividualAgents] = useState<Agent[]>([]);
  const [selectedIndividualAgents, setSelectedIndividualAgents] = useState<string[]>([]);
  const [availableAlgorithms, setAvailableAlgorithms] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [managersLoading, setManagersLoading] = useState(true);

  useEffect(() => {
    if (profile?.organization_id) {
      fetchAgents();
      fetchManagers();
    }
    // Load available algorithms
    setAvailableAlgorithms(RuleManagementService.getAvailableAlgorithms());
  }, [profile]);

  useEffect(() => {
    if (rule) {
      setFormData({
        rule_name: rule.rule_name,
        description: rule.description || '',
        assignment_method: rule.assignment_method || 'round_robin'
      });
      setSelectedAgents(rule.assignment_rule_agents.map(agent => agent.agent_id));
      
      // For edit mode, we need to determine which agents came from managers
      // For now, we'll treat all agents as individual agents in edit mode
      // This is a limitation we can improve later with better data structure
      const agentIds = rule.assignment_rule_agents.map(agent => agent.agent_id);
      setSelectedIndividualAgents(agentIds);
      setSelectedManagers([]); // Reset managers for edit mode
    }
  }, [rule]);

  // Update available individual agents when managers are selected
  useEffect(() => {
    if (profile?.organization_id) {
      updateAvailableIndividualAgents();
    }
  }, [selectedManagers, profile?.organization_id]);

  const fetchAgents = async () => {
    if (!profile?.organization_id) return;
    
    try {
      setAgentsLoading(true);
      const agents = await RuleManagementService.getAvailableAgents(profile.organization_id);
      setAvailableAgents(agents);
    } catch (error) {
      console.error('Error fetching agents:', error);
    } finally {
      setAgentsLoading(false);
    }
  };

  const fetchManagers = async () => {
    if (!profile?.organization_id) return;
    
    try {
      setManagersLoading(true);
      const managers = await RuleManagementService.getManagersWithAgentCounts(profile.organization_id);
      setAvailableManagers(managers);
    } catch (error) {
      console.error('Error fetching managers:', error);
    } finally {
      setManagersLoading(false);
    }
  };

  const updateAvailableIndividualAgents = async () => {
    if (!profile?.organization_id) return;
    
    try {
      const individualAgents = await RuleManagementService.getAvailableIndividualAgents(
        profile.organization_id,
        selectedManagers
      );
      setAvailableIndividualAgents(individualAgents);
    } catch (error) {
      console.error('Error updating available individual agents:', error);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleAgentToggle = (agentId: string) => {
    setSelectedAgents(prev => 
      prev.includes(agentId) 
        ? prev.filter(id => id !== agentId)
        : [...prev, agentId]
    );
  };

  const handleManagerToggle = (managerId: string) => {
    setSelectedManagers(prev => {
      const newSelection = prev.includes(managerId)
        ? prev.filter(id => id !== managerId)
        : [...prev, managerId];
      return newSelection;
    });
  };

  const handleIndividualAgentToggle = (agentId: string) => {
    setSelectedIndividualAgents(prev => {
      const newSelection = prev.includes(agentId)
        ? prev.filter(id => id !== agentId)
        : [...prev, agentId];
      return newSelection;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.rule_name.trim()) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'Rule name is required',
        icon: 'error',
        confirmButtonText: 'OK'
      });
      return;
    }

    if (selectedManagers.length === 0 && selectedIndividualAgents.length === 0 && !rule) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please select at least one manager or individual agent',
        icon: 'error',
        confirmButtonText: 'OK'
      });
      return;
    }

    setLoading(true);

    try {
      if (rule) {
        // Update existing rule
        await RuleManagementService.updateRule(rule.id, {
          rule_name: formData.rule_name,
          description: formData.description,
          assignment_method: formData.assignment_method
        });

        // Only update agents if there are changes in selection
        const currentAgentIds = rule.assignment_rule_agents.map(agent => agent.agent_id);
        const newAgentIds = await RuleManagementService.expandManagerSelections(
          profile!.organization_id!,
          selectedManagers,
          selectedIndividualAgents
        );

        // Check if agent selection has changed
        const hasAgentChanges = 
          currentAgentIds.length !== newAgentIds.length ||
          !currentAgentIds.every(id => newAgentIds.includes(id));

        if (hasAgentChanges) {
          // Remove agents not in selected list
          for (const agentId of currentAgentIds) {
            if (!newAgentIds.includes(agentId)) {
              await RuleManagementService.removeAgentFromRule(rule.id, agentId);
            }
          }

          // Add new agents
          for (const agentId of newAgentIds) {
            if (!currentAgentIds.includes(agentId)) {
              await RuleManagementService.addAgentToRule(rule.id, agentId);
            }
          }
        }

        await Swal.fire({
          title: 'Success!',
          text: `Rule "${formData.rule_name}" has been updated successfully.`,
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        });
      } else {
        // Create new rule
        await RuleManagementService.createCustomRuleWithManagers(
          profile!.organization_id!,
          formData.rule_name,
          formData.description,
          selectedManagers,
          selectedIndividualAgents,
          formData.assignment_method
        );

        await Swal.fire({
          title: 'Success!',
          text: `Rule "${formData.rule_name}" has been created successfully.`,
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        });
      }

      onClose();
    } catch (error) {
      await Swal.fire({
        title: 'Error!',
        text: error instanceof Error ? error.message : 'Failed to save rule',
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
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-full items-center justify-center p-4">
        {/* Backdrop */}
        <div
          className="fixed inset-0 backdrop-blur-sm transition-opacity"
          style={{ backgroundColor: 'var(--color-background-overlay)', backdropFilter: 'blur(4px)' }}
          onClick={onClose}
          aria-hidden="true"
        />

        {/* Modal */}
        <div className="relative transform overflow-hidden rounded-xl bg-white text-left shadow-2xl transition-all sm:my-8 sm:w-full sm:max-w-2xl mx-4">
          {/* Close Button */}
          <button
            onClick={onClose}
            className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors"
            aria-label="Close modal"
          >
            <span className="text-lg font-bold">×</span>
          </button>

          {/* Header */}
          <div className="bg-white px-4 sm:px-8 pt-6 sm:pt-8 pb-4 sm:pb-6">
            <h2 className="text-xl sm:text-2xl font-bold text-neutral-900">
              {rule ? 'Edit Assignment Rule' : 'Create Assignment Rule'}
            </h2>
            <p className="mt-2 text-sm text-neutral-600">
              {rule ? 'Modify rule details and agent assignments' : 'Set up automatic lead distribution for your team'}
            </p>
          </div>

          {/* Content */}
          <form onSubmit={handleSubmit}>
            <div className="bg-white px-4 sm:px-8 pb-6 sm:pb-8">
              <div className="space-y-4 sm:space-y-6">
                {/* Rule Name */}
                <div>
                  <label htmlFor="rule_name" className="block text-sm font-semibold text-neutral-900 mb-2">
                    Rule Name *
                  </label>
                  <input
                    type="text"
                    id="rule_name"
                    value={formData.rule_name}
                    onChange={(e) => handleInputChange('rule_name', e.target.value)}
                    className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200 text-sm sm:text-base"
                    placeholder="Enter rule name (e.g., Sales Team, Support Team)"
                    required
                    disabled={rule?.is_default}
                  />
                  {rule?.is_default && (
                    <p className="mt-2 text-sm text-warning">
                      Default rule names cannot be changed
                    </p>
                  )}
                </div>

                {/* Description */}
                <div>
                  <label htmlFor="description" className="block text-sm font-semibold text-neutral-900 mb-2">
                    Description
                  </label>
                  <textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => handleInputChange('description', e.target.value)}
                    rows={3}
                    className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200 resize-none text-sm sm:text-base"
                    placeholder="Describe the purpose of this rule"
                  />
                </div>

                {/* Assignment Algorithm */}
                <div>
                  <label htmlFor="assignment_method" className="block text-sm font-semibold text-neutral-900 mb-2">
                    Assignment Algorithm *
                  </label>
                  <select
                    id="assignment_method"
                    value={formData.assignment_method}
                    onChange={(e) => handleInputChange('assignment_method', e.target.value as AssignmentMethod)}
                    className="w-full px-3 sm:px-4 py-2 sm:py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors duration-200 text-sm sm:text-base"
                    required
                  >
                    {availableAlgorithms.map((algorithm) => (
                      <option key={algorithm.value} value={algorithm.value}>
                        {algorithm.label} {!algorithm.implemented && '(Coming Soon)'}
                      </option>
                    ))}
                  </select>
                  <div className="mt-2">
                    {availableAlgorithms
                      .filter(algo => algo.value === formData.assignment_method)
                      .map((algorithm) => (
                        <div key={algorithm.value} className="text-xs text-neutral-600">
                          <p className="font-medium">{algorithm.description}</p>
                          {!algorithm.implemented && (
                            <p className="text-warning mt-1">
                              <i className="fas fa-info-circle mr-1"></i>
                              This algorithm will be implemented soon. Currently using Round Robin as fallback.
                            </p>
                          )}
                        </div>
                      ))}
                  </div>
                </div>

                {/* Manager Selection */}
                <div>
                  <label className="block text-sm font-semibold text-neutral-900 mb-2">
                    Select Managers *
                    {rule && (
                      <span className="text-xs text-gray-500 ml-2">
                        (Edit mode: Current agents shown as individual selections)
                      </span>
                    )}
                  </label>
                  {managersLoading ? (
                    <div className="flex items-center justify-center py-6 sm:py-8">
                      <div className="animate-spin rounded-full h-6 sm:h-8 w-6 sm:w-8 border-2 border-primary-200 border-t-primary"></div>
                      <span className="ml-2 sm:ml-3 text-sm text-neutral-600">Loading managers...</span>
                    </div>
                  ) : (
                    <div className="border border-neutral-300 rounded-lg bg-neutral-50 p-2 sm:p-4 max-h-40 sm:max-h-48 overflow-y-auto">
                      {availableManagers.length === 0 ? (
                        <p className="text-center text-neutral-500 py-4 text-sm">
                          No managers available
                        </p>
                      ) : (
                        <div className="space-y-2 sm:space-y-3">
                          {availableManagers.map((manager) => (
                            <label key={manager.id} className="flex items-center space-x-2 sm:space-x-3 p-2 sm:p-3 hover:bg-white rounded-lg cursor-pointer transition-colors">
                              <input
                                type="checkbox"
                                checked={selectedManagers.includes(manager.id)}
                                onChange={() => handleManagerToggle(manager.id)}
                                className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded flex-shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-neutral-900 truncate">
                                  <i className="fas fa-user-tie mr-2 text-primary"></i>
                                  {manager.name}
                                </div>
                                <div className="text-xs text-neutral-500 truncate">
                                  {manager.agentCount} agent{manager.agentCount !== 1 ? 's' : ''} under this manager
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <p className="mt-2 text-xs text-neutral-500">
                    Selecting a manager will automatically include all their agents
                  </p>
                </div>

                {/* Individual Agent Selection */}
                <div>
                  <label className="block text-sm font-semibold text-neutral-900 mb-2">
                    Select Individual Agents
                    {rule && (
                      <span className="text-xs text-gray-500 ml-2">
                        (Current agents from rule)
                      </span>
                    )}
                  </label>
                  <div className="border border-neutral-300 rounded-lg bg-neutral-50 p-2 sm:p-4 max-h-40 sm:max-h-48 overflow-y-auto">
                    {availableIndividualAgents.length === 0 ? (
                      <p className="text-center text-neutral-500 py-4 text-sm">
                        {selectedManagers.length > 0 
                          ? 'All agents are already included via selected managers' 
                          : 'No agents available'
                        }
                      </p>
                    ) : (
                      <div className="space-y-2 sm:space-y-3">
                        {availableIndividualAgents.map((agent) => (
                          <label key={agent.id} className="flex items-center space-x-2 sm:space-x-3 p-2 sm:p-3 hover:bg-white rounded-lg cursor-pointer transition-colors">
                            <input
                              type="checkbox"
                              checked={selectedIndividualAgents.includes(agent.id)}
                              onChange={() => handleIndividualAgentToggle(agent.id)}
                              className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded flex-shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-neutral-900 truncate">
                                <i className="fas fa-user mr-2 text-info"></i>
                                {agent.name}
                              </div>
                              <div className="text-xs text-neutral-500 truncate">{agent.email}</div>
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-neutral-500">
                    Select individual agents from different managers
                  </p>
                </div>

                {/* Selection Summary */}
                <div className="bg-primary-50 p-3 sm:p-4 rounded-lg border border-primary-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-medium text-primary-900">Selection Summary</h4>
                      <div className="mt-1 text-xs text-primary-700">
                        <p>Managers: {selectedManagers.length}</p>
                        <p>Individual Agents: {selectedIndividualAgents.length}</p>
                        <p className="font-medium">Total Agents: {selectedManagers.length + selectedIndividualAgents.length}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-primary-900">
                        {selectedManagers.length + selectedIndividualAgents.length}
                      </div>
                      <div className="text-xs text-primary-600">Total</div>
                    </div>
                  </div>
                </div>

                {/* Assignment Method Info */}
                <div className="bg-primary-50 p-3 sm:p-4 rounded-lg border border-primary-200">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <div className="flex h-6 sm:h-8 w-6 sm:w-8 items-center justify-center rounded-full bg-primary-100">
                        <span className="text-primary text-xs sm:text-sm">ℹ️</span>
                      </div>
                    </div>
                    <div className="ml-2 sm:ml-3 min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-primary-dark">
                        Assignment Method
                      </h3>
                      <div className="mt-1 text-xs sm:text-sm text-primary-dark">
                        <p>Selected agents will receive leads using the {formData.assignment_method === 'round_robin' ? 'round-robin' : formData.assignment_method} algorithm</p>
                        <p>Managers and individual agents are combined for assignment</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-neutral-50 px-4 sm:px-8 py-4 sm:py-6 border-t border-neutral-200">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-3 sm:space-y-0">
                <div className="text-xs sm:text-sm text-neutral-600 order-2 sm:order-1">
                  {rule ? 'Rule will be updated immediately' : 'Rule will be available for campaign assignment'}
                </div>
                <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3 order-1 sm:order-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto px-4 sm:px-6 py-2 text-sm font-semibold text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors duration-200"
                    disabled={loading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full sm:w-auto px-4 sm:px-6 py-2 text-sm font-semibold text-white bg-primary rounded-lg hover:bg-primary-dark transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2 inline-block"></div>
                        {rule ? 'Updating...' : 'Creating...'}
                      </>
                    ) : (
                      rule ? 'Update Rule' : 'Create Rule'
                    )}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { UI_TERMINOLOGY } from '@shared/constants/terminology';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import {
  getLeadManagementCreateRoute,
  getLeadManagementEditRoute,
} from '@shared/utils/roleBasedRoutes';
import { RuleManagementService } from '@crm/integrations/api/ruleManagementService';
import { DefaultRulesService } from '@crm/lead-management/api/defaultRulesService';
import type { AssignmentRule, AssignmentMethod } from '@crm/lead-management/types';
import Swal from 'sweetalert2';
import { StatCard } from '@shared/components/StatCards';

const ASSIGNMENT_METHOD_META: Record<
  AssignmentMethod | 'performance_based' | 'custom',
  { label: string; badgeClass: string; icon: string; implemented: boolean }
> = {
  round_robin: {
    label: 'Round Robin',
    badgeClass: 'bg-success-light text-success',
    icon: 'fa-sync-alt',
    implemented: true
  },
  load_based: {
    label: 'Load-Based',
    badgeClass: 'bg-info-light text-info',
    icon: 'fa-balance-scale',
    implemented: true
  },
  performance_based: {
    label: 'Performance-Based',
    badgeClass: 'bg-warning-light text-warning',
    icon: 'fa-chart-line',
    implemented: false
  },
  location_based: {
    label: 'Location-Based',
    badgeClass: 'bg-primary-light text-primary',
    icon: 'fa-map-marker-alt',
    implemented: true
  },
  custom: {
    label: 'Custom Algorithm',
    badgeClass: 'bg-neutral-100 text-neutral-700',
    icon: 'fa-cogs',
    implemented: false
  }
};

export default function LeadManagement() {
  const navigate = useNavigate();
  const { data: profile, loading: profileLoading } = useProfile();
  const [rules, setRules] = useState<AssignmentRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'active' | 'default' | 'custom'>('all');

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['activeRules', 'totalAgents', 'defaultRules', 'customRules'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.id) {
      const savedOrder = localStorage.getItem(`lead_rules_metrics_order_${profile.id}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['activeRules', 'totalAgents', 'defaultRules', 'customRules']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading lead rules metrics card order:', e)
        }
      }
      setCardOrder(['activeRules', 'totalAgents', 'defaultRules', 'customRules'])
    }
  }, [profile?.id])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (profile?.role) {
      localStorage.setItem(`lead_rules_metrics_order_${profile.id}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const fetchRules = useCallback(async () => {
    if (!profile?.organization_id) {
      setLoading(false);
      setError('Organization context is missing.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Ensure default rules exist
      await DefaultRulesService.ensureDefaultRules(profile.organization_id);

      // Fetch all rules
      const rulesData = await RuleManagementService.getOrganizationRules(profile.organization_id);
      setRules(rulesData);
    } catch (err) {
      console.error('Error fetching rules:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch assignment rules');
    } finally {
      setLoading(false);
    }
  }, [profile?.organization_id]);

  useEffect(() => {
    if (profileLoading) {
      return;
    }

    if (!profile) {
      setLoading(false);
      setError('Unable to load user profile.');
      return;
    }

    void fetchRules();
  }, [profile, profileLoading, fetchRules]);

  const handleCreateRule = () => {
    navigate(getLeadManagementCreateRoute(profile?.role));
  };

  const handleEditRule = (rule: AssignmentRule) => {
    navigate(getLeadManagementEditRoute(rule.id, profile?.role));
  };

  const handleDeleteRule = async (rule: AssignmentRule) => {
    if (rule.is_default) {
      await Swal.fire({
        title: 'Cannot Delete',
        text: 'Default rules cannot be deleted. You can only edit them.',
        icon: 'info',
        confirmButtonText: 'OK'
      });
      return;
    }

    const result = await Swal.fire({
      title: 'Delete Rule?',
      text: `Are you sure you want to delete "${rule.rule_name}"? This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel'
    });

    if (result.isConfirmed) {
      try {
        await RuleManagementService.deleteCustomRule(rule.id);
        await fetchRules();

        await Swal.fire({
          title: 'Deleted!',
          text: `Rule "${rule.rule_name}" has been deleted.`,
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        });
      } catch (err) {
        await Swal.fire({
          title: 'Error!',
          text: err instanceof Error ? err.message : 'Failed to delete rule',
          icon: 'error',
          confirmButtonText: 'OK'
        });
      }
    }
  };

  // Filter rules based on search term and category
  const filteredRules = rules.filter(rule => {
    // Category filter
    if (filterType === 'active' && !rule.is_active) return false;
    if (filterType === 'default' && !rule.is_default) return false;
    if (filterType === 'custom' && rule.is_default) return false;

    if (!searchTerm.trim()) return true;

    const searchLower = searchTerm.toLowerCase();

    // Search by rule name
    if (rule.rule_name.toLowerCase().includes(searchLower)) return true;

    // Search by algorithm name
    const algorithmNames: { [key: string]: string } = {
      'round_robin': 'Round Robin',
      'load_based': 'Load-Based',
      'performance_based': 'Performance-Based',
      'location_based': 'Location-Based'
    };
    const algorithmName = algorithmNames[rule.assignment_method] || rule.assignment_method;
    if (algorithmName.toLowerCase().includes(searchLower)) return true;

    // Search by agent ID or agent name
    return rule.assignment_rule_agents.some(agent =>
      agent.agent_id.toLowerCase().includes(searchLower) ||
      agent.users?.name?.toLowerCase().includes(searchLower)
    );
  });

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="rounded-2xl bg-white p-12 text-center shadow-lg ring-1 ring-neutral-200">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-100 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-lg font-medium text-neutral-900">Loading Assignment Rules...</p>
          <p className="text-sm text-neutral-600 mt-2">Please wait while we fetch your rules</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="mb-6 rounded-xl border border-error-light bg-error-light p-4 shadow-sm">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <i className="fas fa-exclamation-triangle text-error"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error-dark">Error</h3>
              <p className="mt-1 text-sm text-error">{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">

      <div className="mb-6 sm:mb-8">
        <div className="flex flex-col space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-4 sm:space-y-0">
            <div className="flex items-center space-x-3 sm:space-x-4">
              <div className="flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-primary shadow-lg">
                <i className="fas fa-sitemap text-lg sm:text-2xl text-white"></i>
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-neutral-900 truncate">Lead Rules</h1>
            </div>
            <div className="flex items-center space-x-2 sm:space-x-3">
              {/* searchbar for the rules  */}
              <div className="relative">
                <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                <input
                  type="text"
                  placeholder="Search by rule, algorithm, agent..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64"
                />
              </div>
              {UI_TERMINOLOGY.SHOW_CREATE_RULE_BUTTON && (
                <button
                  onClick={handleCreateRule}
                  className="inline-flex items-center px-4 py-2 bg-gradient-primary text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg cursor-pointer"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Create Rule
                </button>
              )}
            </div>
          </div>
          <p className="mt-1 sm:mt-2 text-sm sm:text-base lg:text-lg text-neutral-600">Manage lead rules for automatic lead distribution</p>
        </div>
      </div>


      <div className="mb-6 sm:mb-8 grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'activeRules':
              return (
                <StatCard
                  key={key}
                  title="Active Rules"
                  value={rules.filter(rule => rule.is_active).length}
                  icon="fas fa-check-circle"
                  variant="success"
                  onClick={() => setFilterType(prev => prev === 'active' ? 'all' : 'active')}
                  isActive={filterType === 'active'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'totalAgents':
              return (
                <StatCard
                  key={key}
                  title="Total Agents"
                  value={(() => {
                    const uniqueAgentIds = new Set<string>();
                    rules.forEach(rule => {
                      rule.assignment_rule_agents.forEach(agent => {
                        uniqueAgentIds.add(agent.agent_id);
                      });
                    });
                    return uniqueAgentIds.size;
                  })()}
                  icon="fas fa-users"
                  variant="primary"
                  onClick={() => navigate('/hrms/employees')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'defaultRules':
              return (
                <StatCard
                  key={key}
                  title="Default Rules"
                  value={rules.filter(rule => rule.is_default).length}
                  icon="fas fa-cog"
                  variant="warning"
                  onClick={() => setFilterType(prev => prev === 'default' ? 'all' : 'default')}
                  isActive={filterType === 'default'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'customRules':
              return (
                <StatCard
                  key={key}
                  title="Custom Rules"
                  value={rules.filter(rule => !rule.is_default).length}
                  icon="fas fa-plus-circle"
                  variant="primary"
                  onClick={() => setFilterType(prev => prev === 'custom' ? 'all' : 'custom')}
                  isActive={filterType === 'custom'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            default:
              return null
          }
        })}
      </div>


      {filteredRules.length === 0 ? (
        <div className="rounded-2xl bg-white p-12 text-center shadow-lg ring-1 ring-neutral-200">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-neutral-100 rounded-full mb-6">
            <i className="fas fa-sitemap text-neutral-400 text-3xl"></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-900 mb-2">
            {searchTerm ? 'No Rules Found' : 'No Assignment Rules Yet'}
          </h3>
          <p className="text-neutral-600 mb-6 max-w-md mx-auto">
            {searchTerm
              ? `No rules match your search "${searchTerm}". Try adjusting your search criteria.`
              : 'Create your first assignment rule to automatically distribute leads to your team members.'
            }
          </p>
          {!searchTerm && UI_TERMINOLOGY.SHOW_CREATE_RULE_BUTTON && (
            <button
              onClick={handleCreateRule}
              className="inline-flex items-center px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg cursor-pointer"
            >
              <i className="fas fa-plus mr-2"></i>
              Create First Rule
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {filteredRules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              onEdit={() => handleEditRule(rule)}
              onDelete={() => handleDeleteRule(rule)}
            />
          ))}
        </div>
      )}

    </div>
  );
}

// funcation for the agent btn 

// Rule Card Component
function RuleCard({
  rule,
  onEdit,
  onDelete
}: {
  rule: AssignmentRule;
  onEdit: () => void;
  onDelete: () => void;
}) {
  // Add state for expanded groups
  const [expandedGroups, setExpandedGroups] = useState<{ [key: string]: boolean }>({});

  // Add toggle function
  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <div className="bg-white rounded-lg border border-neutral-200 hover:shadow-lg transition-shadow duration-200">

      <div className="p-6 border-b border-neutral-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${rule.is_default ? 'bg-warning-light' : 'bg-primary-100'
              }`}>
              <i className={`fas ${rule.is_default ? 'fa-cog text-warning' : 'fa-sitemap text-primary'}`}></i>
            </div>
            <div>
              <h3 className="font-semibold text-neutral-900">{rule.rule_name}</h3>
              <p className="text-sm text-neutral-500">{rule.description}</p>
              <span
                className={`inline-block mt-1 px-2 py-0.5 rounded text-xs font-medium ${
                  rule.assignment_target === 'job_application'
                    ? 'bg-info-light text-info'
                    : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {rule.assignment_target === 'job_application' ? 'Recruitment' : 'CRM Leads'}
              </span>
            </div>
          </div>
          <span className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide shadow-sm border ${rule.is_default
            ? 'bg-gradient-to-r from-amber-100 to-orange-100 text-amber-800 border-amber-200'
            : 'bg-gradient-primary text-white border-blue-600 shadow-lg'
            }`}>
            {rule.is_default ? 'Default' : 'Custom'}
          </span>
        </div>
      </div>


      <div className="p-6">

        <div className="mb-6">
          <h4 className="text-sm font-medium text-neutral-700 mb-3">
            {rule.assignment_target === 'job_application' ? 'HR Members' : 'Agents'} ({(() => {
              const uniqueAgentIds = new Set<string>();
              (rule.assignment_rule_agents || []).forEach(agent => {
                uniqueAgentIds.add(agent.agent_id);
              });
              return uniqueAgentIds.size;
            })()})
          </h4>

          {/* Group agents by manager */}
          <div className="space-y-3">
            {(() => {
              const agents = rule.assignment_rule_agents || [];

              // Show message if no agents
              if (agents.length === 0) {
                return (
                  <div className="bg-neutral-50 rounded-lg p-4 text-center">
                    <i className="fas fa-users text-neutral-300 text-2xl mb-2"></i>
                    <p className="text-sm text-neutral-500">No agents assigned to this rule</p>
                  </div>
                );
              }

              // Group agents by their manager
              const agentGroups = new Map<string, { managerName: string; agents: AssignmentRule['assignment_rule_agents']; uniqueAgentIds: Set<string> }>();

              agents.forEach(agent => {
                const groupKey = 'individual';
                if (!agentGroups.has(groupKey)) {
                  agentGroups.set(groupKey, { managerName: 'Individual Agents', agents: [], uniqueAgentIds: new Set<string>() });
                }
                const group = agentGroups.get(groupKey)!;
                if (!group.uniqueAgentIds.has(agent.agent_id)) {
                  group.uniqueAgentIds.add(agent.agent_id);
                  group.agents.push(agent);
                }
              });

              const groups = Array.from(agentGroups.entries());

              if (groups.length === 0) {
                return null;
              }

              return groups.map(([key, group]) => {
                const isExpanded = expandedGroups[key];
                const visibleAgents = isExpanded ? group.agents : group.agents.slice(0, 5);

                return (
                  <div key={key} className="bg-neutral-50 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center space-x-2">
                        <i className="fas fa-users text-primary text-xs"></i>
                        <span className="text-xs font-medium text-neutral-700">
                          {group.managerName} ({group.agents.length})
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-2">
                      {visibleAgents.map((agent) => (
                        <div
                          key={agent.id}
                          className="h-8 px-1.5 py-1 bg-white text-neutral-700 text-xs rounded border border-neutral-300 flex items-center justify-center overflow-hidden shadow-sm min-w-0"
                          title={agent.users?.name || 'Unknown Agent'}
                        >
                          <span className="truncate w-full text-center">{agent.users?.name || 'Unknown Agent'}</span>
                        </div>
                      ))}
                    </div>

                    {group.agents.length > 5 && (
                      <div className="mt-3 flex justify-start">
                        <button
                          onClick={() => toggleGroup(key)}
                          className="px-3 py-1.5 bg-neutral-100 text-neutral-600 text-xs font-medium rounded hover:bg-neutral-200 cursor-pointer transition-colors duration-200"
                        >
                          {isExpanded ? "Show less" : `+${group.agents.length - 5} more`}
                        </button>
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        </div>


        <div className="mb-6">
          <h4 className="text-sm font-medium text-neutral-700 mb-2">Assignment Algorithm</h4>
          <div className="flex items-center space-x-2">
            {(() => {
              const methodMeta =
                ASSIGNMENT_METHOD_META[rule.assignment_method] ?? ASSIGNMENT_METHOD_META.custom;
              return (
                <>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${methodMeta.badgeClass}`}>
                    <i className={`fas ${methodMeta.icon} mr-1`}></i>
                    {methodMeta.label}
                  </span>
                  {!methodMeta.implemented && (
                    <span className="px-2 py-1 bg-neutral-100 text-neutral-600 text-xs rounded">
                      Coming Soon
                    </span>
                  )}
                </>
              );
            })()}
          </div>
        </div>


        <div className="flex space-x-2">
          {UI_TERMINOLOGY.SHOW_EDIT_BUTTON && (
            <button
              onClick={onEdit}
              className="flex-1 px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
            >
              <i className="fas fa-edit mr-1"></i>
              Edit
            </button>
          )}
          {UI_TERMINOLOGY.SHOW_DELETE_BUTTON && !rule.is_default && (
            <button
              onClick={onDelete}
              className="flex-1 px-3 py-2 text-xs font-medium text-error bg-error-light rounded-md hover:bg-error-light transition-colors cursor-pointer"
            >
              <i className="fas fa-trash mr-1"></i>
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

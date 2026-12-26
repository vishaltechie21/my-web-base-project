import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate, useParams, type NavigateOptions, type To } from 'react-router-dom';
import { RuleManagementService } from '@crm/integrations/api/ruleManagementService';
import { ProjectService } from '@shared/api/projectService';
import { ProjectAgentService } from '@shared/api/projectAgentService';
import { useProfile } from '@shared/hooks/useProfile';
import type {
  AssignmentRule,
  AssignmentMethod,
  AssignmentTarget,
  Manager,
  Agent,
  AssignmentAlgorithmOption,
  RecruitmentHrUser,
} from '@crm/lead-management/types';
import type { Project } from '@shared/types/project';
import Swal from 'sweetalert2';
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt';
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard';
import { useFormContext } from '@shared/hooks/useFormContext';
import { getLeadManagementListRoute } from '@shared/utils/roleBasedRoutes';
import { validateInputLength, MAX_GENERAL_TEXT_LENGTH, MAX_NAME_LENGTH, sanitizeAlphabeticInput, validateNameInput
} from '@shared/utils/inputSanitizers';
import { Button, FormField, Input, Select, Textarea, PageHeader, EntryForm } from '@shared/components/ui';

export default function CreateAssignmentRule() {
  const navigate = useNavigate();
  const { ruleId } = useParams<{ ruleId?: string }>();
  const { data: profile } = useProfile();
  const [rule, setRule] = useState<AssignmentRule | null>(null);
  const [formData, setFormData] = useState({
    rule_name: '',
    description: '',
    assignment_method: 'round_robin' as AssignmentMethod,
    assignment_target: 'lead' as AssignmentTarget,
    project_id: '' as string | null
  });
  const [availableHrUsers, setAvailableHrUsers] = useState<RecruitmentHrUser[]>([]);
  const [selectedHrUsers, setSelectedHrUsers] = useState<string[]>([]);
  const [hrUsersLoading, setHrUsersLoading] = useState(false);
  const [availableManagers, setAvailableManagers] = useState<Manager[]>([]);
  const [selectedManagers, setSelectedManagers] = useState<string[]>([]);
  const [availableIndividualAgents, setAvailableIndividualAgents] = useState<Agent[]>([]);
  const [selectedIndividualAgents, setSelectedIndividualAgents] = useState<string[]>([]);
  const [availableAlgorithms, setAvailableAlgorithms] = useState<AssignmentAlgorithmOption[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loading, setLoading] = useState(false);
  const [managersLoading, setManagersLoading] = useState(true);
  const [ruleLoading, setRuleLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const pendingNavigationRef = useRef<{ to: To | number; options?: NavigateOptions } | null>(null);
  const { setIsFormActive, setFormType, setHasUserInteracted } = useFormContext();

  // State for tracking actual agent counts and selected agents list
  const [totalAgentCount, setTotalAgentCount] = useState(0);
  const [agentsFromManagers, setAgentsFromManagers] = useState<Agent[]>([]);
  const [allSelectedAgents, setAllSelectedAgents] = useState<Agent[]>([]);
  const [excludedAgents, setExcludedAgents] = useState<string[]>([]); // Agents excluded even if under manager
  const [ruleErrors, setRuleErrors] = useState<{ rule_name?: string; description?: string }>({});
  const [, setProtectedAgentIds] = useState<Set<string>>(new Set());
  const [lockedAgentIds, setLockedAgentIds] = useState<Set<string>>(new Set()); // Agents that were saved with THIS rule and are permanently locked

  const leadManagementListPath = useMemo(
    () => getLeadManagementListRoute(profile?.role),
    [profile?.role]
  );

  const navigateWithGuardRelease = useCallback(
    (target: To | number, options?: NavigateOptions) => {
      setIsFormActive(false);
      setHasUserInteracted(false);
      if (typeof target === 'number') {
        navigate(target);
      } else {
        navigate(target, options);
      }
    },
    [navigate, setIsFormActive, setHasUserInteracted]
  );

  // Initialize form context for create form
  useEffect(() => {
    setFormType(ruleId ? 'edit' : 'create');
    setIsFormActive(ruleId ? true : false); // Edit mode: active immediately, Create mode: inactive until user interacts
    setHasUserInteracted(ruleId ? true : false);

    return () => {
      setIsFormActive(false);
      setFormType(null);
      setHasUserInteracted(false);
    };
  }, [ruleId, setIsFormActive, setFormType, setHasUserInteracted]);

  // Check if user has interacted with any input field (excluding default values)
  const hasAnyInput = useMemo(() => {
    // Default values that shouldn't trigger form active state
    const defaultValues = {
      assignment_method: 'round_robin',
      assignment_target: 'lead' as AssignmentTarget,
      project_id: ''
    };

    const hasFormData = formData.rule_name.trim().length > 0 ||
      formData.description.trim().length > 0 ||
      (formData.assignment_method !== defaultValues.assignment_method) ||
      (formData.assignment_target !== defaultValues.assignment_target) ||
      (formData.project_id !== defaultValues.project_id && formData.project_id !== null);

    const hasSelections =
      selectedManagers.length > 0 ||
      selectedIndividualAgents.length > 0 ||
      selectedHrUsers.length > 0 ||
      excludedAgents.length > 0;

    return hasFormData || hasSelections;
  }, [formData, selectedManagers, selectedIndividualAgents, selectedHrUsers, excludedAgents]);

  // Update form active state based on user interaction
  useEffect(() => {
    if (hasAnyInput) {
      setHasUserInteracted(true);
      setIsFormActive(true);
    }
  }, [hasAnyInput, setHasUserInteracted, setIsFormActive]);

  const { attemptNavigation } = useNavigationGuard('Please save or cancel the assignment rule before navigating away.');

  useUnsavedChangesPrompt({
    active: hasAnyInput && !submitting,
    message: 'You have unsaved changes. What would you like to do?',
    confirmText: 'Save Rule',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      if (!formRef.current) {
        return false;
      }
      pendingNavigationRef.current = { to, options };
      formRef.current.requestSubmit();
      return false;
    },
    onDeny: async (to, options) => {
      // Reset form and navigate
      setFormData({
        rule_name: '',
        description: '',
        assignment_method: 'round_robin',
        assignment_target: 'lead',
        project_id: ''
      });
      setSelectedManagers([]);
      setSelectedIndividualAgents([]);
      setSelectedHrUsers([]);
      setExcludedAgents([]);
      setRuleErrors({});
      setIsFormActive(false);
      setHasUserInteracted(false);
      pendingNavigationRef.current = null;

      // Always navigate to lead management page (same behavior for browser back and page back button)
      // This ensures browser back discard goes to lead management, not just one step back
      navigateWithGuardRelease(leadManagementListPath, options);
      // Return true to signal that navigation was handled, so guard doesn't call window.history.back()
      return true;
    },
    beforeUnload: true
  })

  const loadRuleData = useCallback(async () => {
    if (!ruleId || !profile?.organization_id) return;

    try {
      setRuleLoading(true);
      const rules = await RuleManagementService.getOrganizationRules(profile.organization_id);
      const foundRule = rules.find(r => r.id === ruleId);
      if (foundRule) {
        setRule(foundRule);
      } else {
        await Swal.fire({
          title: 'Rule Not Found',
          text: 'The rule you are trying to edit does not exist.',
          icon: 'error',
          confirmButtonText: 'OK'
        });
        navigateWithGuardRelease(leadManagementListPath);
      }
    } catch (error) {
      console.error('Error loading rule:', error);
      await Swal.fire({
        title: 'Error',
        text: 'Failed to load rule data',
        icon: 'error',
        confirmButtonText: 'OK'
      });
      navigateWithGuardRelease(leadManagementListPath);
    } finally {
      setRuleLoading(false);
    }
  }, [ruleId, profile?.organization_id, navigateWithGuardRelease, leadManagementListPath]);

  const fetchManagers = useCallback(async () => {
    if (!profile?.organization_id) return;

    try {
      setManagersLoading(true);
      const managers = await RuleManagementService.getManagersWithAgentCounts(profile.organization_id);
      // Filter to ensure only managers and properly type agents
      const typedManagers = managers.map(m => ({
        ...m,
        role: 'manager' as const,
        agents: m.agents?.map(a => ({ 
          ...a, 
          role: a.role as Agent['role'],
          parent_id: a.parent_id ?? undefined
        })) || []
      }));
      setAvailableManagers(typedManagers);
    } catch (error) {
      console.error('Error fetching managers:', error);
    } finally {
      setManagersLoading(false);
    }
  }, [profile?.organization_id]);

  const updateAvailableIndividualAgents = useCallback(async () => {
    if (!profile?.organization_id) return;

    try {
      const individualAgents = await RuleManagementService.getAvailableIndividualAgents(
        profile.organization_id,
        selectedManagers
      );
      // Filter to ensure only agents
      const agentOnlyList = individualAgents.map(a => ({ 
        ...a, 
        role: a.role as Agent['role'],
        parent_id: a.parent_id ?? undefined
      }));
      setAvailableIndividualAgents(agentOnlyList);
    } catch (error) {
      console.error('Error updating available individual agents:', error);
    }
  }, [profile?.organization_id, selectedManagers]);

  // Load rule data if editing
  useEffect(() => {
    if (ruleId && profile?.organization_id) {
      loadRuleData();
    }
  }, [ruleId, profile?.organization_id, loadRuleData]);

  const loadProjects = useCallback(async () => {
    if (!profile) return;

    try {
      setLoadingProjects(true);
      const fetchedProjects = await ProjectService.getProjects(profile);
      setProjects(fetchedProjects);
    } catch (error) {
      console.error('Error loading projects:', error);
    } finally {
      setLoadingProjects(false);
    }
  }, [profile]);

  useEffect(() => {
    if (profile?.organization_id) {
      fetchManagers();
      loadProjects();
    }
    // Load available algorithms
    setAvailableAlgorithms(RuleManagementService.getAvailableAlgorithms(formData.assignment_target));
  }, [profile?.organization_id, fetchManagers, loadProjects, formData.assignment_target]);

  const fetchHrRecruiters = useCallback(async () => {
    if (!profile?.organization_id) return;
    try {
      setHrUsersLoading(true);
      const hrUsers = await RuleManagementService.getAvailableHrRecruiters(profile.organization_id);
      setAvailableHrUsers(hrUsers);
    } catch (error) {
      console.error('Error loading HR recruiters:', error);
    } finally {
      setHrUsersLoading(false);
    }
  }, [profile?.organization_id]);

  useEffect(() => {
    if (formData.assignment_target === 'job_application' && profile?.organization_id) {
      fetchHrRecruiters();
    }
  }, [formData.assignment_target, profile?.organization_id, fetchHrRecruiters]);

  useEffect(() => {
    if (rule) {
      const target = rule.assignment_target === 'job_application' ? 'job_application' : 'lead';
      setFormData({
        rule_name: rule.rule_name,
        description: rule.description || '',
        assignment_method: rule.assignment_method || 'round_robin',
        assignment_target: target,
        project_id: rule.project_id || ''
      });

      // Reset project ref when loading rule (so auto-populate works if project changes)
      previousProjectIdRef.current = rule.project_id || null;

      // For edit mode, we need to determine which agents came from managers
      // For now, we'll treat all agents as individual agents in edit mode
      // This is a limitation we can improve later with better data structure
      const agentIds = rule.assignment_rule_agents.map(agent => agent.agent_id);
      if (target === 'job_application') {
        setSelectedHrUsers(agentIds);
        setSelectedIndividualAgents([]);
        setSelectedManagers([]);
      } else {
        setSelectedIndividualAgents(agentIds);
        setSelectedHrUsers([]);
        setSelectedManagers([]);
      }

      // Lock all agents that were previously saved with this rule
      setLockedAgentIds(new Set(agentIds));
    } else {
      // Reset project ref when creating new rule
      previousProjectIdRef.current = null;
      // Clear locked agents for new rule
      setLockedAgentIds(new Set());
    }
  }, [rule]);

  // Auto-populate agents when project is selected (only on initial selection)
  const previousProjectIdRef = useRef<string | null>(null);
  useEffect(() => {
    const loadProjectAgents = async () => {
      if (!formData.project_id || !profile) {
        previousProjectIdRef.current = formData.project_id;
        return;
      }

      // Only auto-populate if project was just selected (not already selected)
      if (previousProjectIdRef.current === formData.project_id) {
        return;
      }

      try {
        const projectAgents = await ProjectAgentService.getProjectAgents(formData.project_id);
        const agentIds = projectAgents
          .filter(pa => pa.is_active)
          .map(pa => pa.agent_id);

        if (agentIds.length > 0) {
          // Get all available agents to find their IDs
          const allAgents = await RuleManagementService.getAvailableAgents(profile.organization_id!);
          const projectAgentDetails = allAgents.filter(agent => agentIds.includes(agent.id));

          // Auto-select agents from project
          // Only add agents that are not already selected
          const agentsToAdd = projectAgentDetails
            .filter(agent => !selectedIndividualAgents.includes(agent.id))
            .map(agent => agent.id);

          if (agentsToAdd.length > 0) {
            setSelectedIndividualAgents(prev => [...prev, ...agentsToAdd]);

            // Mark these agents as protected since they're from a project
            setProtectedAgentIds(prev => {
              const newSet = new Set(prev);
              agentsToAdd.forEach(agentId => newSet.add(agentId));
              return newSet;
            });

            // Show info message
            void Swal.fire({
              title: 'Agents Auto-Selected',
              html: `${agentsToAdd.length} agent${agentsToAdd.length !== 1 ? 's' : ''} from this project ${agentsToAdd.length !== 1 ? 'have' : 'has'} been automatically added to the rule. These agents cannot be removed as they are assigned to the project.`,
              icon: 'info',
              timer: 4000,
              showConfirmButton: false
            });
          }
        }
      } catch (error) {
        console.error('Error loading project agents:', error);
      } finally {
        previousProjectIdRef.current = formData.project_id;
      }
    };

    loadProjectAgents();
  }, [formData.project_id, profile, selectedIndividualAgents]);

  // Update available individual agents when managers are selected
  useEffect(() => {
    if (profile?.organization_id) {
      updateAvailableIndividualAgents();
    }
  }, [selectedManagers, profile?.organization_id, updateAvailableIndividualAgents]);

  // Calculate total agent counts and build selected agents list
  const calculateAgentCounts = useCallback(async () => {
    if (!profile?.organization_id) return;

    if (formData.assignment_target === 'job_application') {
      setTotalAgentCount(selectedHrUsers.length);
      setAgentsFromManagers([]);
      setAllSelectedAgents([]);
      return;
    }

    try {
      // Get all agents under selected managers
      const agentsFromManagersList = await Promise.all(
        selectedManagers.map(async (managerId) => {
          const agents = await RuleManagementService.getAgentsUnderManager(managerId);
          return agents;
        })
      );
      const flatAgentsFromManagers = agentsFromManagersList.flat()
        .map(a => ({ ...a, role: a.role as Agent['role'], parent_id: a.parent_id ?? undefined }));
      setAgentsFromManagers(flatAgentsFromManagers);

      // Get individual selected agents details
      const allAgents = await RuleManagementService.getAvailableAgents(profile.organization_id);
      const selectedIndividualAgentsList = allAgents
        .filter(agent => selectedIndividualAgents.includes(agent.id))
        .map(a => ({ ...a, role: a.role as Agent['role'], parent_id: a.parent_id ?? undefined }));

      // Combine all selected agents (from managers + individual)
      const allSelected = [...flatAgentsFromManagers, ...selectedIndividualAgentsList];
      // Remove duplicates (but keep excluded agents in the list for UI purposes)
      const uniqueSelectedAgents = allSelected.filter((agent, index, self) =>
        index === self.findIndex(a => a.id === agent.id)
      );
      setAllSelectedAgents(uniqueSelectedAgents);

      // Check which agents are protected (assigned to projects)
      // Agents assigned to ANY project should be protected from removal
      const protectedSet = new Set<string>()
      for (const agent of uniqueSelectedAgents) {
        const protectionStatus = await ProjectAgentService.isAgentProtected(agent.id)
        // Protect if assigned to projects (regardless of rule status)
        // The reason might be 'rule' if agent is in both rule and project, so check details
        if (protectionStatus.isProtected &&
          (protectionStatus.reason === 'project' ||
            (protectionStatus.details?.projectIds && protectionStatus.details.projectIds.length > 0))) {
          protectedSet.add(agent.id)
        }
      }
      setProtectedAgentIds(protectedSet)

      // Calculate total count (excluding excluded agents)
      const totalCount = uniqueSelectedAgents.filter(agent => !excludedAgents.includes(agent.id)).length;
      setTotalAgentCount(totalCount);
    } catch (error) {
      console.error('Error calculating agent counts:', error);
      setTotalAgentCount(0);
      setAgentsFromManagers([]);
      setAllSelectedAgents([]);
    }
  }, [
    profile?.organization_id,
    selectedManagers,
    selectedIndividualAgents,
    excludedAgents,
    formData.assignment_target,
    selectedHrUsers,
  ]);

  // Update agent counts when selections change
  useEffect(() => {
    calculateAgentCounts();
  }, [calculateAgentCounts]);

  const handleInputChange = (field: string, value: string) => {
    if (field === 'rule_name') {
      const original = value;
      const sanitized = sanitizeAlphabeticInput(original);
      const limited = sanitized.slice(0, MAX_NAME_LENGTH);
      const nameMsg = validateNameInput(limited, original);
      setRuleErrors(prev => {
        const next = { ...prev };
        if (nameMsg) next.rule_name = nameMsg; else delete next.rule_name;
        return next;
      });
      setFormData(prev => ({ ...prev, rule_name: limited }));
      return;
    }
    if (field === 'description') {
      const val = value.slice(0, MAX_GENERAL_TEXT_LENGTH);
      const limitMsg = validateInputLength(val, 'text');
      setRuleErrors(prev => {
        const next = { ...prev };
        if (limitMsg) next.description = limitMsg; else delete next.description;
        return next;
      });
      setFormData(prev => ({ ...prev, description: val }));
      return;
    }
    if (field === 'assignment_target') {
      const target = value as AssignmentTarget;
      setFormData((prev) => ({ ...prev, assignment_target: target }));
      setAvailableAlgorithms(RuleManagementService.getAvailableAlgorithms(target));
      if (!rule) {
        setSelectedManagers([]);
        setSelectedIndividualAgents([]);
        setSelectedHrUsers([]);
        setExcludedAgents([]);
      }
      return;
    }
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleHrToggle = (hrId: string) => {
    setSelectedHrUsers((prev) =>
      prev.includes(hrId) ? prev.filter((id) => id !== hrId) : [...prev, hrId]
    );
  };

  const handleManagerToggle = async (managerId: string) => {
    const isDeselecting = selectedManagers.includes(managerId);

    if (isDeselecting && profile?.organization_id) {
      // Check if any agents from this manager are locked (saved with this rule)
      const managerAgents = await RuleManagementService.getAgentsUnderManager(managerId);
      const managerAgentIds = managerAgents.map(agent => agent.id);
      const hasLockedAgents = managerAgentIds.some(id => lockedAgentIds.has(id));

      if (hasLockedAgents) {
        await Swal.fire({
          title: 'Cannot Remove Manager',
          text: 'Some agents from this manager were saved with this rule and cannot be removed. Agents are permanently locked after saving.',
          icon: 'warning',
          confirmButtonText: 'OK'
        });
        return;
      }

      // Clean up excluded agents that belong to that manager
      setExcludedAgents(prev => prev.filter(id => !managerAgentIds.includes(id)));
    }

    setSelectedManagers(prev => {
      const newSelection = prev.includes(managerId)
        ? prev.filter(id => id !== managerId)
        : [...prev, managerId];
      return newSelection;
    });
  };

  const handleIndividualAgentToggle = async (agentId: string) => {
    const isDeselecting = selectedIndividualAgents.includes(agentId);

    // Prevent deselection if agent is locked (was saved with this rule)
    if (isDeselecting && lockedAgentIds.has(agentId)) {
      await Swal.fire({
        title: 'Cannot Remove Agent',
        text: 'This agent was saved with this rule and cannot be removed. Agents are permanently locked after saving.',
        icon: 'warning',
        confirmButtonText: 'OK'
      });
      return;
    }

    // Allow free selection/deselection before saving (no protection check here)
    setSelectedIndividualAgents(prev => {
      const newSelection = prev.includes(agentId)
        ? prev.filter(id => id !== agentId)
        : [...prev, agentId];
      return newSelection;
    });
  };

  // Handle agent toggle from preview section
  const handlePreviewAgentToggle = async (agentId: string, isFromManager: boolean, isIndividual: boolean) => {
    const isCurrentlyExcluded = excludedAgents.includes(agentId);

    if (isCurrentlyExcluded) {
      // Re-checking: remove from excluded list
      setExcludedAgents(prev => prev.filter(id => id !== agentId));
    } else {
      // Unchecking: check if agent is locked first (saved with this rule)
      if (lockedAgentIds.has(agentId)) {
        await Swal.fire({
          title: 'Cannot Remove Agent',
          text: 'This agent was saved with this rule and cannot be removed. Agents are permanently locked after saving.',
          icon: 'warning',
          confirmButtonText: 'OK'
        });
        return;
      }

      // Allow free exclusion before saving (no protection check here)
      // Unchecking: add to excluded list
      setExcludedAgents(prev => [...prev, agentId]);

      // Also remove from individual selection if it was individually selected
      if (isIndividual) {
        await handleIndividualAgentToggle(agentId);
      }
    }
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

    const isRecruitmentRule = formData.assignment_target === 'job_application';

    const expandedAgentIds = isRecruitmentRule
      ? selectedHrUsers
      : (
          await RuleManagementService.expandManagerSelections(
            profile!.organization_id!,
            selectedManagers,
            selectedIndividualAgents
          )
        ).filter((id) => !excludedAgents.includes(id));

    const finalAgentIds = expandedAgentIds;

    if (finalAgentIds.length === 0) {
      await Swal.fire({
        title: 'Validation Error',
        text: isRecruitmentRule
          ? 'Please select at least one HR user with recruitment permission.'
          : 'Please select at least one manager or individual agent. At least one agent must be assigned to the rule.',
        icon: 'error',
        confirmButtonText: 'OK'
      });
      return;
    }

    setSubmitting(true);
    setLoading(true);

    try {
      if (rule) {
        // Update existing rule
        await RuleManagementService.updateRule(rule.id, {
          rule_name: formData.rule_name.trim(),
          description: formData.description,
          assignment_method: formData.assignment_method,
          assignment_target: formData.assignment_target,
          project_id: isRecruitmentRule ? null : formData.project_id || null
        });

        // Only update agents if there are changes in selection
        const currentAgentIds = rule.assignment_rule_agents.map(agent => agent.agent_id);
        const newAgentIds = finalAgentIds;

        // Check if agent selection has changed
        const hasAgentChanges =
          currentAgentIds.length !== newAgentIds.length ||
          !currentAgentIds.every(id => newAgentIds.includes(id));

        if (hasAgentChanges) {
          // Remove agents not in selected list (but check protection first)
          for (const agentId of currentAgentIds) {
            if (!newAgentIds.includes(agentId)) {
              // Check if agent is protected before removing
              const protectionStatus = await ProjectAgentService.isAgentProtected(agentId);
              // Protect if assigned to ANY project (check details in case reason is 'rule' but agent is also in project)
              if (protectionStatus.isProtected &&
                (protectionStatus.reason === 'project' ||
                  (protectionStatus.details?.projectIds && protectionStatus.details.projectIds.length > 0))) {
                await Swal.fire({
                  title: 'Cannot Remove Agent',
                  text: `Agent is assigned to projects and cannot be removed from the rule. Please include this agent in your selection.`,
                  icon: 'warning',
                  confirmButtonText: 'OK'
                });
                setSubmitting(false);
                setLoading(false);
                return;
              }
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

        // Lock all saved agents after successful save
        setLockedAgentIds(new Set(finalAgentIds));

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
          formData.rule_name.trim(),
          formData.description,
          selectedManagers,
          selectedIndividualAgents,
          formData.assignment_method,
          isRecruitmentRule ? null : formData.project_id || null,
          formData.assignment_target,
          selectedHrUsers
        );

        // Lock all saved agents after successful save
        setLockedAgentIds(new Set(finalAgentIds));

        await Swal.fire({
          title: 'Success!',
          text: `Rule "${formData.rule_name}" has been created successfully.`,
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        });
      }

      // Reset form state
      setIsFormActive(false);
      setHasUserInteracted(false);

      const pendingNavigation = pendingNavigationRef.current;
      if (pendingNavigation) {
        pendingNavigationRef.current = null;
        navigateWithGuardRelease(pendingNavigation.to, pendingNavigation.options);
      } else {
        navigateWithGuardRelease(leadManagementListPath);
      }
    } catch (error) {
      await Swal.fire({
        title: 'Error!',
        text: error instanceof Error ? error.message : 'This entry is duplicated and already exists.',
        icon: 'error',
        confirmButtonText: 'OK'
      });
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  const handleCancel = () => {
    void attemptNavigation(leadManagementListPath);
  };

  if (ruleLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="rounded-2xl bg-white p-12 text-center shadow-lg ring-1 ring-neutral-200">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-100 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-lg font-medium text-neutral-900">Loading Rule...</p>
          <p className="text-sm text-neutral-600 mt-2">Please wait while we fetch rule data</p>
        </div>
      </div>
    );
  }

  const standardAgents = availableIndividualAgents.filter(
    agent => agent.role !== 'independent_agent' && agent.role !== 'channel_partner'
  );
  const independentAgents = availableIndividualAgents.filter(agent => agent.role === 'independent_agent');
  const channelPartnerAgents = availableIndividualAgents.filter(agent => agent.role === 'channel_partner');

  return (
    <div className="mx-auto w-full max-w-7xl">
      
      <PageHeader
        title={rule ? 'Edit Assignment Rule' : 'Create Assignment Rule'}
        subtitle={rule ? 'Modify rule details and agent assignments' : 'Set up automatic lead distribution for your team'}
        icon="fas fa-sitemap"
        onBack={() => void attemptNavigation(leadManagementListPath)}
      />

      
      <EntryForm id="assignment-rule-form" ref={formRef} onSubmit={handleSubmit}>
        <div className="bg-white rounded-lg shadow-2xs border border-neutral-200 mb-2">
          <div className="px-3 py-2">
            <div className="space-y-2">
              
              <FormField label="Rule Name" htmlFor="rule_name" required error={ruleErrors.rule_name}>
                <Input
                  id="rule_name"
                  value={formData.rule_name}
                  onChange={(e) => handleInputChange('rule_name', e.target.value)}
                  maxLength={MAX_NAME_LENGTH}
                  placeholder="Enter rule name (letters and spaces only)"
                  required
                  disabled={rule?.is_default}
                  invalid={!!ruleErrors.rule_name}
                />
                {rule?.is_default && (
                  <p className="mt-2 text-sm text-warning">
                    Default rule names cannot be changed
                  </p>
                )}
              </FormField>

              
              <FormField label="Description" htmlFor="description" error={ruleErrors.description}>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  rows={3}
                  maxLength={MAX_GENERAL_TEXT_LENGTH}
                  placeholder="Describe the purpose of this rule"
                  invalid={!!ruleErrors.description}
                  className="resize-none"
                />
              </FormField>

              <FormField label="Rule Target" htmlFor="assignment_target" required>
                <Select
                  id="assignment_target"
                  value={formData.assignment_target}
                  onChange={(e) => handleInputChange('assignment_target', e.target.value)}
                  disabled={!!rule}
                  required
                >
                  <option value="lead">CRM Leads (sales agents)</option>
                  <option value="job_application">Job Applications (HR recruitment)</option>
                </Select>
                <p className="mt-2 text-xs text-neutral-500">
                  {formData.assignment_target === 'job_application'
                    ? 'Assigns career-page applications to HR users with recruitment permission.'
                    : 'Assigns inbound leads to sales agents, managers, and channel partners.'}
                </p>
                {rule && (
                  <p className="mt-1 text-xs text-warning">
                    Rule target cannot be changed after creation.
                  </p>
                )}
              </FormField>

              {formData.assignment_target === 'lead' && (
              <FormField
                label={<>Project <span className="text-neutral-500 font-normal">(Optional)</span></>}
                htmlFor="project_id"
              >
                {loadingProjects ? (
                  <div className="flex items-center justify-center py-8 border border-neutral-300 rounded-lg bg-neutral-50">
                    <div className="animate-spin rounded-full h-6 w-6 border-2 border-primary-200 border-t-primary"></div>
                    <span className="ml-3 text-sm text-neutral-600">Loading projects...</span>
                  </div>
                ) : (
                  <Select
                    id="project_id"
                    value={formData.project_id || ''}
                    onChange={(e) => {
                      const projectId = e.target.value || null;
                      setFormData(prev => ({ ...prev, project_id: projectId }));
                    }}
                  >
                    <option value="">Select a project (optional)</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </Select>
                )}
                <p className="mt-2 text-xs text-neutral-500">
                  <i className="fas fa-info-circle mr-1"></i>
                  Selecting a project will automatically add agents assigned to that project to this rule. Agents will also get access to view this project in deal stages.
                </p>
                {formData.project_id && (
                  <div className="mt-2 p-3 bg-info-light rounded-lg border border-info/20">
                    <div className="flex items-start space-x-2">
                      <i className="fas fa-check-circle text-info mt-0.5"></i>
                      <div className="text-xs text-neutral-700">
                        <p className="font-medium">Project-linked rule</p>
                        <p>Agents in this rule will automatically get access to the selected project.</p>
                      </div>
                    </div>
                  </div>
                )}
              </FormField>
              )}

              <FormField label="Assignment Algorithm" htmlFor="assignment_method" required>
                <Select
                  id="assignment_method"
                  value={formData.assignment_method}
                  onChange={(e) => handleInputChange('assignment_method', e.target.value as AssignmentMethod)}
                  required
                >
                  {availableAlgorithms.map((algorithm) => (
                    <option key={algorithm.value} value={algorithm.value}>
                      {algorithm.label} {!algorithm.implemented && '(Coming Soon)'}
                    </option>
                  ))}
                </Select>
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
              </FormField>

              {formData.assignment_target === 'job_application' && (
              <div>
                <label className="block text-sm font-semibold text-neutral-900 mb-2">
                  Select HR Recruiters *
                </label>
                {hrUsersLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-200 border-t-primary"></div>
                    <span className="ml-3 text-sm text-neutral-600">Loading HR users...</span>
                  </div>
                ) : (
                  <div className="border border-neutral-300 rounded-lg bg-neutral-50 p-3 max-h-48 overflow-y-auto">
                    {availableHrUsers.length === 0 ? (
                      <p className="text-center text-neutral-500 py-4 text-sm">
                        No active HR users with recruitment permission found
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {availableHrUsers.map((hr) => (
                          <label
                            key={hr.id}
                            className="flex items-center space-x-3 p-3 hover:bg-white rounded-lg cursor-pointer transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={selectedHrUsers.includes(hr.id)}
                              onChange={() => handleHrToggle(hr.id)}
                              className="h-4 w-4 text-primary focus:ring-primary border-neutral-300 rounded flex-shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-neutral-900 truncate">{hr.name}</p>
                              <p className="text-xs text-neutral-500 truncate">{hr.email}</p>
                            </div>
                            <span className="text-xs bg-info-light text-info px-2 py-1 rounded">HR</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}

              {formData.assignment_target === 'lead' && (
              <>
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
                    <div className="flex items-center justify-center py-8">
                      <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-200 border-t-primary"></div>
                      <span className="ml-3 text-sm text-neutral-600">Loading managers...</span>
                    </div>
                  ) : (
                    <div className="border border-neutral-300 rounded-lg bg-neutral-50 p-3 max-h-48 overflow-y-auto">
                      {availableManagers.length === 0 ? (
                        <p className="text-center text-neutral-500 py-4 text-sm">
                          No managers available
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {availableManagers.map((manager) => (
                            <label key={manager.id} className="flex items-center space-x-3 p-3 hover:bg-white rounded-lg cursor-pointer transition-colors">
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

                <div>
                  <label className="block text-sm font-semibold text-neutral-900 mb-2">
                    Select Individual Agents
                    {rule && (
                      <span className="text-xs text-gray-500 ml-2">
                        (Current agents from rule)
                      </span>
                    )}
                  </label>
                  <div className="border border-neutral-300 rounded-lg bg-neutral-50 p-3 max-h-48 overflow-y-auto">
                    {standardAgents.length === 0 ? (
                      <p className="text-center text-neutral-500 py-4 text-sm">
                        {selectedManagers.length > 0
                          ? 'All agents are already included via selected managers'
                          : 'No agents available'
                        }
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {standardAgents.map((agent) => (
                          <label key={agent.id} className="flex items-center space-x-3 p-3 hover:bg-white rounded-lg cursor-pointer transition-colors">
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
                                {lockedAgentIds.has(agent.id) && (
                                  <span className="ml-2 text-xs text-primary" title="This agent was saved and is permanently locked">
                                    <i className="fas fa-lock"></i>
                                  </span>
                                )}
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

                <div>
                  <label className="block text-sm font-semibold text-neutral-900 mb-2">
                    Select Independent Agents
                  </label>
                  <div className="border border-neutral-300 rounded-lg bg-neutral-50 p-3 max-h-48 overflow-y-auto">
                    {independentAgents.length === 0 ? (
                      <p className="text-center text-neutral-500 py-4 text-sm">
                        No independent agents available
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {independentAgents.map((agent) => (
                          <label key={agent.id} className="flex items-center space-x-3 p-3 hover:bg-white rounded-lg cursor-pointer transition-colors">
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
                                {lockedAgentIds.has(agent.id) && (
                                  <span className="ml-2 text-xs text-primary" title="This agent was saved and is permanently locked">
                                    <i className="fas fa-lock"></i>
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-neutral-500 truncate">{agent.email}</div>
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-neutral-500">
                    Select independent agents for assignment
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-neutral-900 mb-2">
                    Select Channel Partners
                  </label>
                  <div className="border border-neutral-300 rounded-lg bg-neutral-50 p-3 max-h-48 overflow-y-auto">
                    {channelPartnerAgents.length === 0 ? (
                      <p className="text-center text-neutral-500 py-4 text-sm">
                        No channel partners available
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {channelPartnerAgents.map((agent) => (
                          <label key={agent.id} className="flex items-center space-x-3 p-3 hover:bg-white rounded-lg cursor-pointer transition-colors">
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
                                {lockedAgentIds.has(agent.id) && (
                                  <span className="ml-2 text-xs text-primary" title="This agent was saved and is permanently locked">
                                    <i className="fas fa-lock"></i>
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-neutral-500 truncate">{agent.email}</div>
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-neutral-500">
                    Select channel partners for assignment
                  </p>
                </div>

              
                {allSelectedAgents.length > 0 && (
                  <div>
                    <div className="mb-2">
                      <div className="flex items-center space-x-3 mb-2">
                        <div className="w-10 h-10 rounded-lg bg-success-light flex items-center justify-center">
                          <i className="fas fa-users text-success text-lg"></i>
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-neutral-900">Selected Agents Preview</h3>
                          <p className="text-xs text-neutral-500">
                            {allSelectedAgents.length} agent{allSelectedAgents.length !== 1 ? 's' : ''} will be included in this rule
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="bg-white rounded-lg shadow-2xs border border-neutral-200 p-3">
                      <div className="mb-2 flex items-start space-x-2 p-3 bg-info-light rounded-lg border border-info/20">
                        <i className="fas fa-info-circle text-info mt-0.5"></i>
                        <p className="text-sm text-neutral-700">
                          These are all agents that will receive leads through this assignment rule. Uncheck any agent to exclude them from this rule. You can re-check them anytime.
                        </p>
                      </div>
                      <div className="space-y-3 max-h-80 overflow-y-auto pr-2">
                        {allSelectedAgents.map((agent) => {
                          // Check if agent comes from a manager
                          const isFromManager = agentsFromManagers.some(a => a.id === agent.id);
                          const isIndividual = selectedIndividualAgents.includes(agent.id);
                          const isExcluded = excludedAgents.includes(agent.id);
                          const isChecked = !isExcluded;

                          // Find manager name for this agent
                          const agentManagerId = agent.parent_id;
                          const agentManager = agentManagerId
                            ? availableManagers.find(m => m.id === agentManagerId)
                            : null;
                          const managerName = agentManager?.name || null;

                          const inclusionMethod = isFromManager && isIndividual
                            ? { label: 'Manager & Individual', color: 'bg-primary text-white', icon: 'fa-users' }
                            : isFromManager
                              ? { label: 'Manager Selection', color: 'bg-primary-100 text-primary-700', icon: 'fa-user-tie' }
                              : { label: 'Individual Selection', color: 'bg-success-light text-success', icon: 'fa-user' };

                          return (
                            <label
                              key={agent.id}
                            className={`flex items-center space-x-4 p-4 bg-neutral-50 rounded-lg border-2 cursor-pointer transition-all duration-200 group ${
                              isChecked
                                  ? 'border-neutral-200 hover:shadow-md hover:border-primary-200'
                                  : 'border-neutral-300 bg-neutral-100 opacity-60'
                                }`}
                            >
                            
                              <div className="flex-shrink-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={lockedAgentIds.has(agent.id) && isChecked}
                                  onChange={() => handlePreviewAgentToggle(agent.id, isFromManager, isIndividual)}
                                  className="h-5 w-5 text-primary focus:ring-primary border-neutral-300 rounded cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </div>

                            
                              <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center shadow-sm group-hover:shadow-md transition-shadow ${
                                isChecked ? 'bg-success-light' : 'bg-neutral-300'
                                  }`}>
                                <i className={`fas fa-user text-lg ${isChecked ? 'text-success' : 'text-neutral-500'}`}></i>
                              </div>

                            
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center space-x-2 mb-1">
                                  <h4 className={`text-sm font-semibold truncate ${isChecked ? 'text-neutral-900' : 'text-neutral-500'}`}>
                                    {agent.name}
                                  </h4>
                                  {lockedAgentIds.has(agent.id) && (
                                    <span className="text-xs text-primary" title="This agent was saved with this rule and is permanently locked">
                                      <i className="fas fa-lock"></i>
                                    </span>
                                  )}
                                </div>
                                <p className={`text-xs truncate mb-1 ${isChecked ? 'text-neutral-500' : 'text-neutral-400'}`}>
                                  {agent.email}
                                </p>
                                {managerName && (
                                  <p className={`text-xs truncate mb-2 ${isChecked ? 'text-neutral-600' : 'text-neutral-400'}`}>
                                    <i className="fas fa-user-tie mr-1.5 text-primary"></i>
                                    Manager: <span className="font-medium">{managerName}</span>
                                  </p>
                                )}
                                <div className="flex items-center space-x-2">
                                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium shadow-sm ${
                                    isChecked ? inclusionMethod.color : 'bg-neutral-200 text-neutral-500'
                                      }`}>
                                    <i className={`fas ${inclusionMethod.icon} mr-1.5 text-xs`}></i>
                                    {inclusionMethod.label}
                                  </span>
                                </div>
                              </div>

                            
                              <div className="flex-shrink-0">
                                <div className={`w-2 h-2 rounded-full shadow-sm ${isChecked ? 'bg-success' : 'bg-neutral-400'}`}></div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </>
              )}

              
              <div className="bg-primary-50 p-3 rounded-lg border border-primary-200">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-medium text-primary-900">Selection Summary</h4>
                    <div className="mt-1 text-xs text-primary-700">
                      {formData.assignment_target === 'job_application' ? (
                        <>
                          <p>HR Recruiters: {selectedHrUsers.length}</p>
                          <p className="font-medium">Total Assignees: {totalAgentCount}</p>
                        </>
                      ) : (
                        <>
                          <p>Managers: {selectedManagers.length}</p>
                          <p>Individual Agents: {selectedIndividualAgents.length}</p>
                          <p className="font-medium">Total Agents: {totalAgentCount}</p>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-primary-900">
                      {totalAgentCount}
                    </div>
                    <div className="text-xs text-primary-600">
                      {formData.assignment_target === 'job_application' ? 'Total HR' : 'Total Agents'}
                    </div>
                  </div>
                </div>
              </div>

              
              <div className="bg-primary-50 p-3 rounded-lg border border-primary-200">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100">
                      <i className="fas fa-info-circle text-primary"></i>
                    </div>
                  </div>
                  <div className="ml-3 min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-primary-dark">
                      Assignment Method
                    </h3>
                    <div className="mt-1 text-xs sm:text-sm text-primary-dark">
                      <p>
                        Selected members will receive{' '}
                        {formData.assignment_target === 'job_application'
                          ? 'job applications'
                          : 'leads'}{' '}
                        using the{' '}
                        {formData.assignment_method === 'round_robin'
                          ? 'round-robin'
                          : formData.assignment_method}{' '}
                        algorithm
                      </p>
                      {formData.assignment_target === 'lead' && (
                        <p>Managers and individual agents are combined for assignment</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        
        <div className="bg-white rounded-lg shadow-2xs border border-neutral-200">
          <div className="px-3 py-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-3 sm:space-y-0">
              <div className="text-sm text-neutral-600 order-2 sm:order-1">
                {rule ? 'Rule will be updated immediately' : 'Rule will be available for campaign assignment'}
              </div>
              <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3 order-1 sm:order-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCancel}
                  disabled={loading}
                  className="w-full sm:w-auto"
                >
                  Cancel
                </Button>
                <Button size="sm" type="submit" disabled={loading} className="w-full sm:w-auto">
                  {loading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2 inline-block"></div>
                      {rule ? 'Updating...' : 'Creating...'}
                    </>
                  ) : (
                    rule ? 'Update Rule' : 'Create Rule'
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </EntryForm>
    </div>
  );
}


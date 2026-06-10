import { API_BASE_URL, getAuthHeaders } from '../api';
import { supabase } from '../lib/supabase';
import type {
  AssignmentMethod,
  AssignmentRule,
  AssignmentTarget,
  ManagerAgentPerformance,
  Manager,
  Agent,
  RecruitmentHrUser,
} from '../types/assignment';
import type { CrmUserProfile } from '../types/user';
import { ProjectAgentService } from './projectAgentService';

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
});

export class RuleManagementService {
  private static readonly ASSIGNABLE_AGENT_ROLES: Agent['role'][] = ['agent', 'independent_agent', 'channel_partner'];

  private static isAssignableAgentRole(role: unknown): role is Agent['role'] {
    return typeof role === 'string' && this.ASSIGNABLE_AGENT_ROLES.includes(role as Agent['role']);
  }

  private static async fetchUsers(params: {
    organizationId: string;
    roles?: string[];
    parentId?: string;
    status?: string;
  }): Promise<Array<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>>> {
    const query = new URLSearchParams();
    query.append('organization_id', params.organizationId);
    if (params.status) {
      query.append('status', params.status);
    }
    if (params.parentId) {
      query.append('reporting_manager_id', params.parentId);
    }
    if (params.roles && params.roles.length > 0) {
      params.roles.forEach((role) => query.append('role', role));
    }

    const response = await fetch(`${API_BASE_URL}/api/users?${query.toString()}`, {
      headers: getHeaders()
    });

    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || 'Failed to fetch users');
    }

    const result = await response.json();
    const rows = (result?.data as Array<Record<string, unknown>> | undefined) || [];
    return rows.map((row) => ({
      id: String(row.id || ''),
      name: String(row.name || ''),
      email: String(row.email || ''),
      role: String(row.role || 'other') as CrmUserProfile['role'],
      status: String(row.status || 'inactive') as CrmUserProfile['status'],
      parent_id: row.parent_id ? String(row.parent_id) : null
    }));
  }

  // Get all rules for an organization
  static async getOrganizationRules(organizationId: string): Promise<AssignmentRule[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/assignment-rules/${organizationId}`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch rules');
      }

      const result = await response.json();
      return (result.data as AssignmentRule[]) || [];
    } catch (error) {
      console.error('Error in getOrganizationRules:', error);
      return [];
    }
  }

  // Create a new custom rule
  static async getAvailableHrRecruiters(organizationId: string): Promise<RecruitmentHrUser[]> {
    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, role, status, permissions')
      .eq('organization_id', organizationId)
      .eq('role', 'hr')
      .eq('status', 'active');

    if (error) {
      console.error('Error fetching HR recruiters:', error);
      return [];
    }

    return (data || [])
      .filter((user) => {
        const permissions = (user.permissions as string[] | null) || [];
        return permissions.includes('recruitment');
      })
      .map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'hr' as const,
        status: user.status,
      }));
  }

  static async createCustomRule(
    organizationId: string,
    ruleName: string,
    description: string,
    agentIds: string[],
    assignmentMethod: AssignmentMethod = 'round_robin',
    projectId?: string | null,
    assignmentTarget: AssignmentTarget = 'lead'
  ): Promise<AssignmentRule> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/assignment-rules`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          organizationId,
          ruleName,
          description,
          agentIds,
          assignmentMethod,
          projectId: assignmentTarget === 'lead' ? projectId : null,
          assignmentTarget,
        })
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to create rule');
      }

      const result = await response.json();
      const newRule = result.data as AssignmentRule;

      // Sync agents to project_agents if project_id is set
      if (projectId && agentIds.length > 0) {
        try {
          await ProjectAgentService.syncAgentsFromRule(newRule.id);
        } catch (syncError) {
          console.error('Error syncing agents to project:', syncError);
        }
      }

      return newRule;
    } catch (error) {
      console.error('Error in createCustomRule:', error);
      throw error;
    }
  }

  // Update rule details
  static async updateRule(
    ruleId: string,
    updates: {
      rule_name?: string;
      description?: string;
      is_active?: boolean;
      assignment_method?: AssignmentMethod;
      assignment_target?: AssignmentTarget;
      project_id?: string | null;
    }
  ): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/assignment-rules/${ruleId}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(updates)
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to update rule');
      }

      // Sync agents to project_agents if project_id is being set or updated
      if (updates.project_id !== undefined) {
        try {
          await ProjectAgentService.syncAgentsFromRule(ruleId);
        } catch (syncError) {
          console.error('Error syncing agents to project:', syncError);
        }
      }
    } catch (error) {
      console.error('Error in updateRule:', error);
      throw error;
    }
  }

  // Add agent to rule
  static async addAgentToRule(ruleId: string, agentId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/assignment-rules/add-agent`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ruleId, agentId })
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to add agent');
      }
    } catch (error) {
      console.error('Error in addAgentToRule:', error);
      throw error;
    }
  }

  // Remove agent from rule
  static async removeAgentFromRule(ruleId: string, agentId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/assignment-rules/remove-agent`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ruleId, agentId })
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to remove agent');
      }
    } catch (error) {
      console.error('Error in removeAgentFromRule:', error);
      throw error;
    }
  }

  // Delete custom rule (not default ones)
  static async deleteCustomRule(ruleId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/assignment-rules/${ruleId}`, {
        method: 'DELETE',
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to delete rule');
      }
    } catch (error) {
      console.error('Error in deleteCustomRule:', error);
      throw error;
    }
  }

  // Get performance summary for manager
  static async getManagerAgentPerformance(managerId: string): Promise<ManagerAgentPerformance> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/assignment-rules/performance/${managerId}`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch performance');
      }

      const result = await response.json();
      return result.data as ManagerAgentPerformance;
    } catch (error) {
      console.error('Error in getManagerAgentPerformance:', error);
      return {
        totalAgents: 0,
        totalLeads: 0,
        activeLeads: 0,
        convertedLeads: 0,
        conversionRate: '0.0'
      };
    }
  }

  // Expansion and Helper methods - These can still use other services or local logic if they are complex UI helpers

  static async getAvailableAgents(organizationId: string): Promise<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[]> {
    const users = await this.fetchUsers({
      organizationId,
      roles: [...this.ASSIGNABLE_AGENT_ROLES],
      status: 'active'
    });

    return users.filter((user) => this.isAssignableAgentRole(user.role));
  }

  /**
   * Fetches all active members in the organization regardless of role.
   * Used for project assignments where any team member can be assigned.
   */
  static async getAvailableMembers(organizationId: string): Promise<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[]> {
    return this.fetchUsers({
      organizationId,
      status: 'active'
      // No role filter — include agents, managers, HR, etc.
    });
  }

  static async getManagersWithAgentCounts(organizationId: string): Promise<Manager[]> {
    const managers = await this.fetchUsers({
      organizationId,
      roles: ['manager'],
      status: 'active'
    });

    const enrichedManagers = await Promise.all(
      managers.map(async (manager) => {
        const agents = await this.getAgentsUnderManager(manager.id);
        return {
          id: manager.id,
          name: manager.name,
          email: manager.email,
          role: 'manager' as const,
          status: manager.status,
          agentCount: agents.length,
          agents
        };
      })
    );

    return enrichedManagers;
  }

  static async getAgentsUnderManager(managerId: string): Promise<Agent[]> {
    const response = await fetch(`${API_BASE_URL}/api/users?reporting_manager_id=${managerId}`, {
      headers: getHeaders()
    });

    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || 'Failed to fetch manager agents');
    }

    const result = await response.json();
    const rows = (result?.data as Array<Record<string, unknown>> | undefined) || [];

    return rows
      .map((row) => ({
        id: String(row.id || ''),
        name: String(row.name || ''),
        email: String(row.email || ''),
        role: String(row.role || ''),
        status: String(row.status || 'inactive'),
        parent_id: row.parent_id ? String(row.parent_id) : null
      }))
      .filter((user): user is Omit<Agent, 'parent_id'> & { parent_id: string | null } => this.isAssignableAgentRole(user.role))
      .map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        parent_id: user.parent_id
      }));
  }

  static async getAvailableIndividualAgents(organizationId: string, selectedManagers: string[]): Promise<Agent[]> {
    const allAgents = await this.getAvailableAgents(organizationId);
    const assignableAgents: Agent[] = allAgents
      .filter((agent) => this.isAssignableAgentRole(agent.role))
      .map((agent) => ({
        id: agent.id,
        name: agent.name,
        email: agent.email,
        role: agent.role as Agent['role'],
        status: agent.status,
        parent_id: agent.parent_id ?? null
      }));

    return assignableAgents.filter((agent) => !agent.parent_id || !selectedManagers.includes(agent.parent_id));
  }

  static async expandManagerSelections(
    _organizationId: string,
    selectedManagers: string[],
    selectedIndividualAgents: string[]
  ): Promise<string[]> {
    const managerAgents = await Promise.all(
      selectedManagers.map((managerId) => this.getAgentsUnderManager(managerId))
    );
    const managerAgentIds = managerAgents.flat().map((agent) => agent.id);
    return Array.from(new Set([...managerAgentIds, ...selectedIndividualAgents]));
  }

  static async createCustomRuleWithManagers(
    organizationId: string,
    ruleName: string,
    description: string,
    selectedManagers: string[],
    selectedIndividualAgents: string[],
    assignmentMethod: AssignmentMethod = 'round_robin',
    projectId?: string | null,
    assignmentTarget: AssignmentTarget = 'lead',
    selectedHrIds: string[] = []
  ): Promise<AssignmentRule> {
    const finalAgentIds =
      assignmentTarget === 'job_application'
        ? selectedHrIds
        : await this.expandManagerSelections(
            organizationId,
            selectedManagers,
            selectedIndividualAgents
          );

    return this.createCustomRule(
      organizationId,
      ruleName,
      description,
      finalAgentIds,
      assignmentMethod,
      projectId,
      assignmentTarget
    );
  }

  static getAvailableAlgorithms(
    target: AssignmentTarget = 'lead'
  ): Array<{ value: AssignmentMethod; label: string; description: string; implemented: boolean }> {
    const loadDescription =
      target === 'job_application'
        ? 'Assigns to HR with the fewest active job applications'
        : 'Assigns to agent with lowest number of open leads';

    return [
      {
        value: 'round_robin',
        label: 'Round Robin',
        description: 'Distributes records evenly among members in rotation',
        implemented: true,
      },
      {
        value: 'load_based',
        label: 'Load-Based',
        description: loadDescription,
        implemented: true,
      },
      {
        value: 'location_based',
        label: 'Location-Based',
        description: 'Matches location with assignee profile',
        implemented: true,
      },
    ];
  }
}

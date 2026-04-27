import { API_BASE_URL, getAuthHeaders } from '../api';
import type { AssignmentMethod, AssignmentRule, ManagerAgentPerformance } from '../types/assignment';
import type { CrmUserProfile } from '../types/user';
import { ProjectAgentService } from './projectAgentService';

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
});

export class RuleManagementService {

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
  static async createCustomRule(
    organizationId: string,
    ruleName: string,
    description: string,
    agentIds: string[],
    assignmentMethod: AssignmentMethod = 'round_robin',
    projectId?: string | null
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
          projectId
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

  static async getAvailableAgents(_organizationId: string): Promise<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[]> {
    // This could also be an API call to a users list, but for now we'll keep it as a helper or move it to UserService
    // If it's a direct Supabase call, we should ideally move it.
    // For now, let's keep it as is or move to a general UserService if available.
    return []; // Placeholder - should call an API
  }

  static getAvailableAlgorithms(): Array<{ value: AssignmentMethod, label: string, description: string, implemented: boolean }> {
    return [
      { value: 'round_robin', label: 'Round Robin', description: 'Distributes leads evenly among agents in rotation', implemented: true },
      { value: 'load_based', label: 'Load-Based', description: 'Assigns to agent with lowest number of open leads', implemented: true },
      { value: 'location_based', label: 'Location-Based', description: 'Matches lead location (City) with agent location', implemented: true }
    ];
  }
}

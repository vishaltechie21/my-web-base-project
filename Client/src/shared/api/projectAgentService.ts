import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type { CrmUserProfile } from '@shared/types/user';
import type { ProjectAgent } from '@shared/types/project';

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
});

export class ProjectAgentService {
  static AgentProtectionDefault = { isProtected: false, reason: null as string | null };

  static mapProjectAgentDetails(row: Record<string, unknown>): ProjectAgent & {
    users?: { id: string; name: string; email: string } | null;
  } {
    const usersRaw = row.users as Record<string, unknown> | null | undefined;
    return {
      id: String(row.id || ''),
      project_id: String(row.project_id || ''),
      agent_id: String(row.agent_id || ''),
      is_active: Boolean(row.is_active),
      created_at: String(row.created_at || ''),
      updated_at: String(row.updated_at || ''),
      users: usersRaw
        ? {
            id: String(usersRaw.id || ''),
            name: String(usersRaw.name || ''),
            email: String(usersRaw.email || '')
          }
        : null
    };
  }

  static async getProjectAgents(projectId: string): Promise<ProjectAgent[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/project-agents/project/${projectId}`, {
        headers: getHeaders()
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch project agents');
      }
      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('Error in getProjectAgents:', error);
      throw error;
    }
  }

  static async getAgentProjects(agentId: string): Promise<string[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/project-agents/agent/${agentId}`, {
        headers: getHeaders()
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch agent projects');
      }
      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('Error in getAgentProjects:', error);
      throw error;
    }
  }

  static async assignAgentToProject(projectId: string, agentId: string): Promise<ProjectAgent> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/project-agents/assign`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ projectId, agentId })
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to assign agent');
      }
      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error in assignAgentToProject:', error);
      throw error;
    }
  }

  static async removeAgentFromProject(projectId: string, agentId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/project-agents/remove`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ projectId, agentId })
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to remove agent');
      }
    } catch (error) {
      console.error('Error in removeAgentFromProject:', error);
      throw error;
    }
  }

  static async assignAgentsToProject(projectId: string, agentIds: string[], _user: CrmUserProfile, projectName?: string, agentNames?: string[]): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/project-agents/assign-bulk`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ projectId, agentIds, projectName, agentNames })
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to assign agents');
      }
    } catch (error) {
      console.error('Error in assignAgentsToProject:', error);
      throw error;
    }
  }

  static async isAgentAssignedToProject(agentId: string, projectId: string): Promise<boolean> {
    try {
      const projects = await this.getAgentProjects(agentId);
      return projects.includes(projectId);
    } catch (error) {
      console.error('Error in isAgentAssignedToProject:', error);
      return false;
    }
  }

  static async getProjectAgentsWithDetails(projectId: string): Promise<Array<ProjectAgent & {
    users?: { id: string; name: string; email: string } | null;
  }>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/project-agents/project/${projectId}/details`, {
        headers: getHeaders()
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch project agents with details');
      }
      const result = await response.json();
      const rows = (result.data as Array<Record<string, unknown>> | undefined) || [];
      return rows.map((row) => this.mapProjectAgentDetails(row));
    } catch (error) {
      console.error('Error in getProjectAgentsWithDetails:', error);
      throw error;
    }
  }

  static async syncAgentsFromRule(ruleId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/project-agents/sync-from-rule`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ruleId })
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to sync agents');
      }
    } catch (error) {
      console.error('Error in syncAgentsFromRule:', error);
      throw error;
    }
  }

  static async isAgentProtected(agentId: string): Promise<{
    isProtected: boolean;
    reason: string | null;
    details?: { projectIds?: string[] };
  }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/project-agents/agent/${agentId}/protected`, {
        headers: getHeaders()
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to check agent protection');
      }
      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error in isAgentProtected:', error);
      return this.AgentProtectionDefault;
    }
  }
}



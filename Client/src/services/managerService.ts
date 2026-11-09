import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type { CrmUserProfile } from '@shared/types/user';
import { UserService } from '@shared/api/userService';

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
});

export interface LeadAssignmentData {
  leadId: string;
  assignedTo: string;
  assignedBy: string;
}

export interface UserCreationData {
  name: string;
  email: string;
  role: 'agent';
  phone?: string;
  parentId: string;
  organizationId: string;
}

export interface TeamPerformanceMetrics {
  totalLeads: number;
  qualifiedLeads: number;
  conversionRate: number;
  teamSize: number;
  averageResponseTime: number;
  topPerformer: string;
}

export interface AgentPerformanceMetrics {
  totalLeads: number;
  activeLeads: number;
  convertedLeads: number;
  conversionRate: string;
  averageResponseTime?: number;
  lastActivityDate?: string;
  qualifiedLeads?: number;
  recentActivity?: number;
}

export interface ManagerTeamMember extends CrmUserProfile {
  performance: AgentPerformanceMetrics;
}

type LeadSummary = {
  id: string;
  status?: string;
  [key: string]: unknown;
};

type TeamAgent = Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>;

export class ManagerService {
  private user: CrmUserProfile | null;

  constructor(user: CrmUserProfile | null) {
    this.user = user;
  }

  async getAssignedLeads(): Promise<LeadSummary[]> {
    const response = await fetch(`${API_BASE_URL}/api/manager/leads/assigned`, {
      headers: getHeaders()
    });
    if (!response.ok) throw new Error('Failed to fetch assigned leads');
    const result = await response.json();
    return result.data || [];
  }

  async getUnassignedLeads(): Promise<LeadSummary[]> {
    const response = await fetch(`${API_BASE_URL}/api/manager/leads/unassigned`, {
      headers: getHeaders()
    });
    if (!response.ok) throw new Error('Failed to fetch unassigned leads');
    const result = await response.json();
    return result.data || [];
  }

  async assignLeadToAgent(leadId: string, agentId: string): Promise<boolean> {
    const response = await fetch(`${API_BASE_URL}/api/manager/leads/assign`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ leadId, agentId })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to assign lead');
    return result.success;
  }

  async getTeamMembers(): Promise<ManagerTeamMember[]> {
    const response = await fetch(`${API_BASE_URL}/api/manager/team/members`, {
      headers: getHeaders()
    });
    if (!response.ok) throw new Error('Failed to fetch team members');
    const result = await response.json();
    const agents = result.data || [];

    const agentsWithPerformance = await Promise.all(
      agents.map(async (agent: TeamAgent) => {
        const performance = await this.getAgentPerformance(agent.id);
        return { ...agent, performance };
      })
    );

    return agentsWithPerformance;
  }

  async getAgentPerformance(agentId: string): Promise<AgentPerformanceMetrics> {
    const response = await fetch(`${API_BASE_URL}/api/manager/agent/${agentId}/performance`, {
      headers: getHeaders()
    });
    if (!response.ok) throw new Error('Failed to fetch agent performance');
    const result = await response.json();
    return result.data;
  }

  async toggleAgentStatus(agentId: string, isBlocked: boolean): Promise<boolean> {
    const response = await fetch(`${API_BASE_URL}/api/manager/agent/toggle-status`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ agentId, isBlocked })
    });
    const result = await response.json();
    return result.success;
  }

  async updateAgentDetails(agentId: string, updates: { name?: string; email?: string }): Promise<boolean> {
    const response = await fetch(`${API_BASE_URL}/api/users/${agentId}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(updates)
    });
    const result = await response.json();
    return result.success;
  }

  async createAgent(agentData: UserCreationData): Promise<boolean> {
    if (!this.user) return false;
    const result = await UserService.createAgent({
      name: agentData.name,
      email: agentData.email,
      phone: agentData.phone || '',
      managerId: this.user.id,
      organizationId: agentData.organizationId
    });
    return result.success;
  }

  async getTeamPerformanceMetrics(): Promise<TeamPerformanceMetrics> {
    const response = await fetch(`${API_BASE_URL}/api/manager/team/performance`, {
      headers: getHeaders()
    });
    if (!response.ok) throw new Error('Failed to fetch team metrics');
    const result = await response.json();
    return result.data;
  }

  async updateLeadStatus(leadId: string, status: string, notes?: string): Promise<boolean> {
    const response = await fetch(`${API_BASE_URL}/api/leads/${leadId}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status, description: notes })
    });
    const result = await response.json();
    return result.success;
  }

  async getLeadsForQualification(): Promise<LeadSummary[]> {
    const leads = await this.getAssignedLeads();
    const priorityOrder: Record<string, number> = {
      'Not Contacted': 1,
      'Attempted to Contact': 2,
      'Contacted': 3,
      'Qualified': 4,
      'Unqualified': 5,
      'Lost Lead': 6
    };

    return leads.sort((a, b) => {
      const aStatus = typeof a.status === 'string' ? a.status : '';
      const bStatus = typeof b.status === 'string' ? b.status : '';
      return (priorityOrder[aStatus] || 7) - (priorityOrder[bStatus] || 7);
    });
  }
}

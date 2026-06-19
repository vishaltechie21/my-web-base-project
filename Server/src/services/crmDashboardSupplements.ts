import { supabase } from '../config/database.js';
import type { DashboardActor } from './crmDashboardService.js';

export interface AgentPerformanceMetrics {
  totalLeads: number;
  activeLeads: number;
  convertedLeads: number;
  conversionRate: string;
  qualifiedLeads: number;
  recentActivity: number;
  averageResponseTime: number;
}

export interface ManagerTeamMemberRow {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
  performance: AgentPerformanceMetrics;
}

export interface TeamPerformanceMetrics {
  totalLeads: number;
  qualifiedLeads: number;
  conversionRate: number;
  teamSize: number;
  averageResponseTime: number;
  topPerformer: string;
}

async function getAgentPerformance(managerId: string, agentId: string): Promise<AgentPerformanceMetrics> {
  const { data: agent, error: agentError } = await supabase
    .from('users')
    .select('id')
    .eq('id', agentId)
    .eq('parent_id', managerId)
    .eq('role', 'agent')
    .single();

  if (agentError || !agent) {
    return {
      totalLeads: 0,
      activeLeads: 0,
      convertedLeads: 0,
      conversionRate: '0',
      qualifiedLeads: 0,
      recentActivity: 0,
      averageResponseTime: 0,
    };
  }

  const { data: leads, error: leadsError } = await supabase
    .from('leads')
    .select('id, status, created_at')
    .eq('assigned_to', agentId);

  if (leadsError) {
    return {
      totalLeads: 0,
      activeLeads: 0,
      convertedLeads: 0,
      conversionRate: '0',
      qualifiedLeads: 0,
      recentActivity: 0,
      averageResponseTime: 0,
    };
  }

  const totalLeads = leads?.length || 0;
  const qualifiedLeads = leads?.filter((lead) => lead.status === 'Qualified').length || 0;
  const conversionRate = totalLeads > 0 ? ((qualifiedLeads / totalLeads) * 100).toFixed(1) : '0';

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const recentActivity =
    leads?.filter((lead) => new Date(lead.created_at) >= sevenDaysAgo).length || 0;

  return {
    totalLeads,
    activeLeads: leads?.filter((lead) => lead.status !== 'Closed').length || 0,
    convertedLeads: qualifiedLeads,
    conversionRate,
    qualifiedLeads,
    recentActivity,
    averageResponseTime: 2.5,
  };
}

/**
 * Mirrors client ManagerService.getTeamMembers for dashboard only.
 */
export async function getManagerDashboardTeamMembers(managerId: string): Promise<ManagerTeamMemberRow[]> {
  const { data: agents, error } = await supabase
    .from('users')
    .select(
      `
        *,
        leads_count:leads!leads_assigned_to_fkey(count)
      `
    )
    .eq('parent_id', managerId)
    .eq('role', 'agent')
    .order('name');

  if (error) {
    console.error('Error fetching team members:', error);
    return [];
  }

  const agentsWithPerformance = await Promise.all(
    (agents || []).map(async (agent) => {
      const performance = await getAgentPerformance(managerId, agent.id);
      return {
        ...agent,
        performance,
      } as ManagerTeamMemberRow;
    })
  );

  return agentsWithPerformance;
}

export async function getManagerDashboardTeamPerformance(managerId: string): Promise<TeamPerformanceMetrics> {
  const teamMembers = await getManagerDashboardTeamMembers(managerId);

  const { data: agents } = await supabase.from('users').select('id').eq('parent_id', managerId).eq('role', 'agent');
  const agentIds = agents?.map((a) => a.id) || [];

  let assignedLeads: { status?: string | null }[] = [];
  if (agentIds.length > 0) {
    const { data: leads } = await supabase
      .from('leads')
      .select('status')
      .in('assigned_to', agentIds);
    assignedLeads = leads || [];
  }

  const totalLeads = assignedLeads.length;
  const qualifiedLeads = assignedLeads.filter((lead) => lead.status === 'Qualified').length;
  const conversionRate = totalLeads > 0 ? (qualifiedLeads / totalLeads) * 100 : 0;

  return {
    totalLeads,
    qualifiedLeads,
    conversionRate,
    teamSize: teamMembers.length,
    averageResponseTime: 2.5,
    topPerformer: teamMembers.length > 0 ? teamMembers[0]?.name || 'N/A' : 'N/A',
  };
}

export async function getManagerAgentCount(managerId: string): Promise<number> {
  const { count, error } = await supabase
    .from('users')
    .select('id', { count: 'exact', head: true })
    .eq('parent_id', managerId)
    .eq('role', 'agent');

  if (error || count === null) return 0;
  return count;
}

export async function getAgentLeadCounts(agentId: string): Promise<{ nonContacted: number; contacted: number }> {
  const { count: nonContactedCount } = await supabase
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .or('is_deal.is.null,is_deal.eq.false')
    .eq('assigned_to', agentId)
    .eq('status', 'Not Contacted');

  const { count: contactedCount } = await supabase
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .or('is_deal.is.null,is_deal.eq.false')
    .eq('assigned_to', agentId)
    .eq('status', 'Contacted');

  return {
    nonContacted: nonContactedCount || 0,
    contacted: contactedCount || 0,
  };
}

export async function buildCrmDashboardSupplements(actor: DashboardActor): Promise<{
  managerTeamMembers?: ManagerTeamMemberRow[];
  managerTeamPerformance?: TeamPerformanceMetrics;
  managerAgentCount?: number;
  agentLeadCounts?: { nonContacted: number; contacted: number };
}> {
  if (actor.role === 'manager') {
    const [managerTeamMembers, managerTeamPerformance, managerAgentCount] = await Promise.all([
      getManagerDashboardTeamMembers(actor.id),
      getManagerDashboardTeamPerformance(actor.id),
      getManagerAgentCount(actor.id),
    ]);
    return { managerTeamMembers, managerTeamPerformance, managerAgentCount };
  }
  if (actor.role === 'agent') {
    const agentLeadCounts = await getAgentLeadCounts(actor.id);
    return { agentLeadCounts };
  }
  return {};
}

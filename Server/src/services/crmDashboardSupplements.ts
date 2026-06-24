import { supabase } from '../config/database.js';
import { HierarchyService } from '../authorization/HierarchyService.js';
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

async function getAgentPerformance(agentId: string): Promise<AgentPerformanceMetrics> {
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
 * Team members visible to the actor (structural descendants + delegated grants).
 */
export async function getManagerDashboardTeamMembers(
  actorId: string,
  organizationId: string | null
): Promise<ManagerTeamMemberRow[]> {
  if (!organizationId) {
    return [];
  }

  const visibleTeamIds = await HierarchyService.getVisibleTeamUserIds(organizationId, actorId);
  if (visibleTeamIds.length === 0) {
    return [];
  }

  const { data: members, error } = await supabase
    .from('users')
    .select(
      `
        *,
        leads_count:leads!leads_assigned_to_fkey(count)
      `
    )
    .in('id', visibleTeamIds)
    .order('name');

  if (error) {
    console.error('Error fetching team members:', error);
    return [];
  }

  const membersWithPerformance = await Promise.all(
    (members || []).map(async (member) => {
      const performance = await getAgentPerformance(member.id);
      return {
        ...member,
        performance,
      } as ManagerTeamMemberRow;
    })
  );

  return membersWithPerformance;
}

export async function getManagerDashboardTeamPerformance(
  actorId: string,
  organizationId: string | null
): Promise<TeamPerformanceMetrics> {
  const teamMembers = await getManagerDashboardTeamMembers(actorId, organizationId);

  const assigneeIds = teamMembers.map((m) => m.id as string);

  let assignedLeads: { status?: string | null }[] = [];
  if (assigneeIds.length > 0) {
    const { data: leads } = await supabase
      .from('leads')
      .select('status')
      .in('assigned_to', assigneeIds);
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

export async function getManagerAgentCount(
  actorId: string,
  organizationId: string | null
): Promise<number> {
  if (!organizationId) {
    return 0;
  }

  const visibleTeamIds = await HierarchyService.getVisibleTeamUserIds(organizationId, actorId);
  return visibleTeamIds.length;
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
  const orgId = actor.organization_id ?? null;

  if (orgId) {
    const visibleTeamIds = await HierarchyService.getVisibleTeamUserIds(orgId, actor.id);
    if (visibleTeamIds.length > 0) {
      const [managerTeamMembers, managerTeamPerformance, managerAgentCount] = await Promise.all([
        getManagerDashboardTeamMembers(actor.id, orgId),
        getManagerDashboardTeamPerformance(actor.id, orgId),
        getManagerAgentCount(actor.id, orgId),
      ]);
      return { managerTeamMembers, managerTeamPerformance, managerAgentCount };
    }
  }

  if (actor.role === 'agent') {
    const agentLeadCounts = await getAgentLeadCounts(actor.id);
    return { agentLeadCounts };
  }

  return {};
}

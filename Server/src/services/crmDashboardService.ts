import { supabase } from '../config/database.js';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { HierarchyService } from '../authorization/HierarchyService.js';
import { fetchScopedTaskEvents } from './taskQueryService.js';
import {
  getDashboardMetrics,
  latestTasks,
  type DashboardMetrics,
  type DashboardTask,
} from './crmDashboardMetrics.js';

/** User context loaded from DB by the controller (do not trust headers alone). */
export interface DashboardActor {
  organization_id: string;
  id: string;
  role: string;
  permissions?: string[];
}

const DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

function formatDate(value: string | number | Date | null | undefined): string {
  if (!value) return '--/--/----';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '--/--/----';
  return DATE_FORMATTER.format(date);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LeadRow = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type UserRow = any;

export interface SystemAnalyticsData {
  month: string
  organizations: number
  managers: number
  agents: number
  leads: number
}

export interface SystemActivity {
  id: string
  message: string
  timestamp: string
  icon: string
  color: string
}

export interface LeadActivity {
  id: string
  leadName: string
  company: string | null
  status: string
  timestamp: string
  description: string
}

export interface PipelineAnalyticsData {
  month: string
  managers?: number
  agents?: number
  totalLeads?: number
  // Lead status data for agents
  notContacted?: number
  attemptedToContact?: number
  contacted?: number
  qualified?: number
  unqualified?: number
  junkLead?: number
  lostLead?: number
}

export interface DashboardData {
  metrics: DashboardMetrics
  recentTasks: DashboardTask[]
  recentLeads: LeadRow[]
  teamMembers?: UserRow[]
  systemAnalytics?: SystemAnalyticsData[]
  systemActivity?: SystemActivity[]
  leadActivities?: LeadActivity[]
  pipelineAnalytics?: PipelineAnalyticsData[]
}

/**
 * CRM dashboard aggregation (server-side Supabase service role + explicit scoping).
 */
export class CrmDashboardService {
  private user: DashboardActor;

  constructor(user: DashboardActor) {
    this.user = user;
  }

  private taskScopeOrganizationId(): string | null {
    if (this.user?.role === 'organization') {
      return this.user.id;
    }
    return this.user?.organization_id || null;
  }

  private async getDescendantIds(): Promise<string[]> {
    if (!this.user?.id || this.user.role === 'administrator' || this.user.role === 'organization') {
      return [];
    }
    const orgId = this.user.organization_id || '';
    if (!orgId) {
      return [];
    }
    return await HierarchyService.getVisibleTeamUserIds(orgId, this.user.id);
  }

  /**
   * Get dashboard data based on user role and permissions
   */
  async getDashboardData(): Promise<DashboardData> {
    const descendantIds = await this.getDescendantIds();
    const isSupervisor = descendantIds.length > 0;

    // For supervisors, get leads with agent info, otherwise get regular leads
    const recentLeadsPromise = isSupervisor
      ? this.getRecentLeadsWithAgentInfo(descendantIds)
      : this.getRecentLeads()

    // One read of the tasks serves both the counts and the activity feed.
    const tasks = fetchScopedTaskEvents(this.user.id, this.user.role, this.taskScopeOrganizationId())

    const [metrics, taskList, recentLeads, teamMembers, systemAnalytics, systemActivity, leadActivities, pipelineAnalytics] = await Promise.all([
      getDashboardMetrics(
        {
          userId: this.user.id,
          userRole: this.user.role,
          organizationId: this.user.organization_id,
          permissions: this.user.permissions,
        },
        tasks
      ),
      tasks,
      recentLeadsPromise,
      this.getTeamMembers(descendantIds),
      this.getSystemAnalytics(),
      this.getSystemActivity(),
      this.getLeadActivities(),
      this.getPipelineAnalytics(descendantIds)
    ])

    const result: DashboardData = {
      metrics,
      recentTasks: latestTasks(taskList),
      recentLeads,
    };
    if (teamMembers !== undefined) {
      result.teamMembers = teamMembers;
    }
    if (systemAnalytics !== undefined) {
      result.systemAnalytics = systemAnalytics;
    }
    if (systemActivity !== undefined) {
      result.systemActivity = systemActivity;
    }
    if (leadActivities !== undefined) {
      result.leadActivities = leadActivities;
    }
    if (pipelineAnalytics !== undefined) {
      result.pipelineAnalytics = pipelineAnalytics;
    }
    return result;
  }

  /**
   * Get system analytics data with custom date range
   */
  async getSystemAnalyticsWithDateRange(startYear?: number, startMonth?: number, endYear?: number, endMonth?: number): Promise<SystemAnalyticsData[] | undefined> {
    return this.getSystemAnalytics(startYear, startMonth, endYear, endMonth)
  }

  /**
   * Get pipeline analytics data with custom date range
   */
  async getPipelineAnalyticsWithDateRange(startYear?: number, startMonth?: number, endYear?: number, endMonth?: number): Promise<PipelineAnalyticsData[] | undefined> {
    const descendantIds = await this.getDescendantIds();
    return this.getPipelineAnalytics(descendantIds, startYear, startMonth, endYear, endMonth)
  }

  /**
   * Get recent leads based on user role
   */
  private async getRecentLeads(): Promise<LeadRow[]> {
    // Administrator doesn't see individual leads - they see organizations
    if (this.user?.role === 'administrator') {
      return []
    }

    // For organization role, fetch leads with assigned_user data
    if (this.user?.role === 'organization') {
      const query = supabase
        .from('leads')
        .select(`
          *,
          assigned_user:assigned_to(
            id,
            name,
            email
          )
        `)
        .eq('organization_id', this.user.id)
        .neq('status', 'Qualified')
        .order('created_at', { ascending: false })
        .limit(10)

      const { data: leadsData, error } = await query

      if (error || !leadsData) {
        return []
      }

      return leadsData
    }

    // For other roles, use the standard query
    const leadsQuery = await this.buildLeadsQuery()
    const { data: leadsData, error } = await leadsQuery

    if (error || !leadsData) {
      return []
    }

    return leadsData
      .filter(lead => lead.status !== 'Qualified')
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10)
  }

  private async getRecentLeadsWithAgentInfo(agentIds: string[]): Promise<LeadRow[]> {
    if (agentIds.length === 0) {
      return []
    }

    const { data: leadsData, error: leadsError } = await supabase
      .from('leads')
      .select(`
        *,
        assigned_user:assigned_to(
          id,
          name,
          email
        )
      `)
      .in('assigned_to', agentIds)
      .neq('status', 'Qualified')

    if (leadsError || !leadsData) {
      console.error('Error fetching leads with agent info:', leadsError)
      return []
    }

    return leadsData
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10) as unknown as LeadRow[]
  }

  private async getTeamMembers(descendantIds: string[]): Promise<UserRow[] | undefined> {
    if (this.user?.role === 'administrator') {
      return (await supabase.from('users').select('*').eq('role', 'organization').limit(10)).data || []
    }
    if (this.user?.role === 'organization') {
      return (await supabase.from('users').select('*').eq('organization_id', this.user.id)).data || []
    }

    if (descendantIds.length > 0) {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .in('id', descendantIds)
        .limit(10)
      if (error) {
        console.error('Error fetching team members:', error)
        return undefined
      }
      return data || []
    }

    return undefined
  }

  /**
   * Build base leads query builder (with select) for applying filters
   */
  private async buildBaseLeadsQuery() {
    let query = supabase.from('leads').select('*')

    switch (this.user?.role) {
      case 'administrator':
        // Administrator sees all leads
        break
      case 'organization':
        // Organization sees leads in their organization
        query = query.eq('organization_id', this.user.id)
        break
      default: {
        const descendantIds = await this.getDescendantIds()
        if (descendantIds.length > 0) {
          const assigneeIds = Array.from(new Set([this.user!.id, ...descendantIds]))
          query = query.in('assigned_to', assigneeIds)
        } else {
          query = query.eq('assigned_to', this.user?.id)
        }
        break
      }
    }

    // Use range to fetch all leads without 1000 limit restriction
    return query.range(0, 999999)
  }

  /**
   * Build leads query based on user role and permissions
   */
  private async buildLeadsQuery() {
    return await this.buildBaseLeadsQuery()
  }

  /**
   * Build users query based on user role and permissions
   */
  private async buildUsersQuery() {
    const query = supabase.from('users').select('*')

    switch (this.user?.role) {
      case 'administrator':
        // Administrator sees all users
        break
      case 'organization':
        // Organization sees users in their organization
        query.eq('organization_id', this.user.id)
        break
      case 'manager':
        // Manager sees users under them
        query.eq('parent_id', this.user.id)
        break
      case 'agent':
        // Agent sees their own data for analytics
        query.eq('id', this.user.id)
        break
      default:
        // No access
        return { data: [], error: null }
    }

    return query.order('created_at', { ascending: false })
  }

  /**
   * Get system analytics data for administrators
   */
  private async getSystemAnalytics(startYear?: number, startMonth?: number, endYear?: number, endMonth?: number): Promise<SystemAnalyticsData[] | undefined> {
    if (this.user?.role !== 'administrator') {
      return undefined
    }

    try {
      const now = new Date()
      const months = []

      // Use provided date range or default to last 6 months
      const startDate = startYear && startMonth !== undefined
        ? new Date(startYear, startMonth, 1)
        : new Date(now.getFullYear(), now.getMonth() - 5, 1)

      const endDate = endYear && endMonth !== undefined
        ? new Date(endYear, endMonth + 1, 0) // Last day of the month
        : new Date(now.getFullYear(), now.getMonth(), 0) // Last day of current month

      // Generate months in the range
      const current = new Date(startDate)
      while (current <= endDate) {
        const monthLabel = formatDate(current)
        months.push({ month: monthLabel, date: new Date(current) })
        current.setMonth(current.getMonth() + 1)
      }

      const analyticsData: SystemAnalyticsData[] = []

      for (const { month, date } of months) {
        const monthStart = new Date(date.getFullYear(), date.getMonth(), 1)
        const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0)

        const monthEndISO = new Date(monthEnd.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString()

        // Use count queries to get real totals (not limited to 1000)
        const [orgsResult, managersResult, agentsResult, leadsResult] = await Promise.all([
          supabase
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('role', 'organization')
            .gte('created_at', monthStart.toISOString())
            .lte('created_at', monthEndISO),
          supabase
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('role', 'manager')
            .gte('created_at', monthStart.toISOString())
            .lte('created_at', monthEndISO),
          supabase
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('role', 'agent')
            .gte('created_at', monthStart.toISOString())
            .lte('created_at', monthEndISO),
          // Get leads created up to end of this month (cumulative - all leads up to end of month)
          supabase
            .from('leads')
            .select('id', { count: 'exact', head: true })
            .lte('created_at', monthEndISO)
        ])

        analyticsData.push({
          month,
          organizations: orgsResult.count || 0,
          managers: managersResult.count || 0,
          agents: agentsResult.count || 0,
          leads: leadsResult.count || 0
        })
      }

      return analyticsData
    } catch (error) {
      console.error('Error fetching system analytics:', error)
      return undefined
    }
  }

  private async getPipelineAnalytics(
    descendantIds?: string[],
    startYear?: number,
    startMonth?: number,
    endYear?: number,
    endMonth?: number
  ): Promise<PipelineAnalyticsData[] | undefined> {
    // Only show pipeline analytics for agents, managers, and organizations
    if (this.user?.role === 'administrator') {
      return undefined
    }

    try {
      const resolvedDescendantIds = descendantIds || (this.user?.role === 'manager' ? await this.getDescendantIds() : []);
      // Generate month range based on date range parameters or default to 10 months
      const now = new Date()
      let startDate: Date
      let endDate: Date

      if (startYear !== undefined && startMonth !== undefined && endYear !== undefined && endMonth !== undefined) {
        // Use provided date range
        startDate = new Date(startYear, startMonth, 1)
        endDate = new Date(endYear, endMonth + 1, 0) // Last day of end month
      } else {
        // Default to past 6 months + current + next 3 months
        startDate = new Date(now.getFullYear(), now.getMonth() - 6, 1)
        endDate = new Date(now.getFullYear(), now.getMonth() + 3, 0)
      }

      const months = []
      const currentDate = new Date(startDate)

      // Generate all months in the range
      while (currentDate <= endDate) {
        const monthKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`
        const monthName = formatDate(currentDate)

        months.push({
          monthKey,
          monthName,
          monthStart: new Date(currentDate.getFullYear(), currentDate.getMonth(), 1),
          monthEnd: new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0),
          data: this.user?.role === 'agent' ? {
            notContacted: 0,
            attemptedToContact: 0,
            contacted: 0,
            qualified: 0,
            unqualified: 0,
            junkLead: 0,
            lostLead: 0
          } : {
            managers: 0,
            agents: 0,
            totalLeads: 0
          }
        })

        // Move to next month
        currentDate.setMonth(currentDate.getMonth() + 1)
      }

      if (this.user?.role === 'agent') {
        // For agents: Use count queries with status filters for each month
        for (const month of months) {
          const monthStartISO = month.monthStart.toISOString()
          const monthEndISO = new Date(month.monthEnd.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString()

          // Count leads by status for this month - build separate queries for each status
          const [notContactedResult, attemptedResult, contactedResult, qualifiedResult, unqualifiedResult, junkResult, lostResult] = await Promise.all([
            supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('assigned_to', this.user.id)
              .eq('status', 'Not Contacted')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO),
            supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('assigned_to', this.user.id)
              .eq('status', 'Attempted to Contact')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO),
            supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('assigned_to', this.user.id)
              .eq('status', 'Contacted')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO),
            supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('assigned_to', this.user.id)
              .eq('status', 'Qualified')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO),
            supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('assigned_to', this.user.id)
              .eq('status', 'Unqualified')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO),
            supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('assigned_to', this.user.id)
              .eq('status', 'Junk Lead')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO),
            supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('assigned_to', this.user.id)
              .eq('status', 'Lost Lead')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO)
          ])

          month.data.notContacted = notContactedResult.count || 0
          month.data.attemptedToContact = attemptedResult.count || 0
          month.data.contacted = contactedResult.count || 0
          month.data.qualified = qualifiedResult.count || 0
          month.data.unqualified = unqualifiedResult.count || 0
          month.data.junkLead = junkResult.count || 0
          month.data.lostLead = lostResult.count || 0
        }
      } else {
        // For managers and organizations: Use count queries for users and leads
        for (const month of months) {
          const monthStartISO = month.monthStart.toISOString()
          const monthEndISO = new Date(month.monthEnd.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString()

          if (this.user?.role === 'organization') {
            // Count managers for this month
            const managersResult = await supabase
              .from('users')
              .select('id', { count: 'exact', head: true })
              .eq('organization_id', this.user.id)
              .eq('role', 'manager')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO)

            // Count agents for this month
            const agentsResult = await supabase
              .from('users')
              .select('id', { count: 'exact', head: true })
              .eq('organization_id', this.user.id)
              .eq('role', 'agent')
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO)

            // Count leads for this month
            const leadsResult = await supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('organization_id', this.user.id)
              .gte('created_at', monthStartISO)
              .lte('created_at', monthEndISO)

            month.data.managers = managersResult.count || 0
            month.data.agents = agentsResult.count || 0
            month.data.totalLeads = leadsResult.count || 0
          } else if (this.user?.role === 'manager') {
            const agentIds = resolvedDescendantIds

            if (agentIds.length > 0) {
              // Count agents for this month (agents under this manager)
              const agentsResult = await supabase
                .from('users')
                .select('id', { count: 'exact', head: true })
                .in('id', agentIds)
                .gte('created_at', monthStartISO)
                .lte('created_at', monthEndISO)

              // Count leads for this month (leads assigned to agents under this manager)
              const leadsResult = await supabase
                .from('leads')
                .select('id', { count: 'exact', head: true })
                .in('assigned_to', agentIds)
                .gte('created_at', monthStartISO)
                .lte('created_at', monthEndISO)

              month.data.agents = agentsResult.count || 0
              month.data.totalLeads = leadsResult.count || 0
            } else {
              month.data.agents = 0
              month.data.totalLeads = 0
            }
            // Managers don't show manager count
            month.data.managers = 0
          }
        }
      }

      // Convert to final array format
      const pipelineData: PipelineAnalyticsData[] = months.map(({ monthName, data }) => ({
        month: monthName,
        ...data
      }))

      return pipelineData
    } catch (error) {
      console.error('Error fetching pipeline analytics:', error)
      return []
    }
  }

  /**
   * Get lead activities for agents - real data from database
   */
  private async getLeadActivities(): Promise<LeadActivity[] | undefined> {
    // Only show lead activities for agents
    if (this.user?.role !== 'agent') {
      return undefined
    }

    try {
      // Get recent leads assigned to this agent
      const leadsQuery = await this.buildLeadsQuery()
      const { data: leadsData, error } = await leadsQuery

      if (error || !leadsData) {
        console.error('Error fetching leads for activities:', error)
        return []
      }

      // Convert leads to activities based on their status and timestamps
      const activities: LeadActivity[] = leadsData
        .filter(lead => lead.status && lead.status !== 'Not Contacted') // Only show leads with activity
        .map(lead => {
          // Use activity_time if available, otherwise use updated_at, fallback to created_at
          const timestamp = lead.activity_time || lead.updated_at || lead.created_at

          // Generate description based on status
          const getDescription = (status: string) => {
            switch (status) {
              case 'Qualified':
                return 'Lead qualified'
              case 'Contacted':
                return 'Successfully contacted'
              case 'Attempted to Contact':
                return 'Contact attempt made'
              case 'Unqualified':
                return 'Lead marked as unqualified'
              case 'Junk Lead':
                return 'Lead marked as junk'
              case 'Lost Lead':
                return 'Lead lost'
              default:
                return 'Lead status updated'
            }
          }

          return {
            id: lead.id,
            leadName: lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'Unknown Lead',
            company: lead.company,
            status: lead.status,
            timestamp: timestamp,
            description: getDescription(lead.status)
          }
        })
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()) // Sort by most recent first
        .slice(0, 8) // Limit to 8 most recent activities

      return activities
    } catch (error) {
      console.error('Error fetching lead activities:', error)
      return []
    }
  }

  /**
   * Get recent system activity for administrators
   */
  private async getSystemActivity(): Promise<SystemActivity[] | undefined> {
    if (this.user?.role !== 'administrator') {
      return undefined
    }

    try {
      // Get recent leads with organization information
      const { data: recentLeads, error } = await supabase
        .from('leads')
        .select(`
          id,
          created_at,
          organization_id,
          organizations:users!leads_organization_id_fkey!inner(name)
        `)
        .order('created_at', { ascending: false })
        .limit(5)

      if (error) {
        console.error('Error fetching recent leads:', error)
        return undefined
      }

      if (!recentLeads || recentLeads.length === 0) {
        return []
      }

      // Group leads by organization and date to create activity entries
      const activityMap = new Map<string, { count: number, orgName: string, timestamp: string }>()

      recentLeads.forEach(lead => {
        const orgNameRaw = (lead.organizations as unknown as Record<string, unknown>)?.name
        const orgName = typeof orgNameRaw === 'string' ? orgNameRaw : 'Unknown Organization'
        const date = new Date(lead.created_at)
        const dateKey = date.toDateString()

        if (activityMap.has(dateKey)) {
          const existing = activityMap.get(dateKey)!
          existing.count += 1
        } else {
          activityMap.set(dateKey, {
            count: 1,
            orgName,
            timestamp: this.formatTimestamp(date)
          })
        }
      })

      // Convert to activity array
      const activities: SystemActivity[] = Array.from(activityMap.values())
        .map((activity, index) => ({
          id: `activity-${index}`,
          message: `${activity.count} new leads imported in ${activity.orgName}`,
          timestamp: activity.timestamp,
          icon: 'fas fa-chart-bar',
          color: 'text-primary'
        }))

      return activities.slice(0, 5) // Return only 5 most recent
    } catch (error) {
      console.error('Error fetching system activity:', error)
      return undefined
    }
  }

  /**
   * Format timestamp to relative time
   */
  private formatTimestamp(date: Date): string {
    try {
      // Convert Date to ISO string and parse with date-fns
      const isoString = date.toISOString();
      const parsedDate = parseISO(isoString);
      const timeAgo = formatDistanceToNow(parsedDate, { addSuffix: true });

      // Customize the output to match the existing format
      if (timeAgo.includes('less than a minute')) {
        return 'Just now';
      }

      return timeAgo;
    } catch (error) {
      console.error('Error formatting timestamp:', error);
      return 'Just now';
    }
  }
}


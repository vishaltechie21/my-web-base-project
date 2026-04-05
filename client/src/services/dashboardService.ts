import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { Database } from '../../../supabase/types/database.types'
import { formatDistanceToNow, parseISO } from 'date-fns'
import { formatDate } from '../utils/dateFormat'

type LeadRow = Database['public']['Tables']['leads']['Row']
type UserRow = Database['public']['Tables']['users']['Row']

export interface DashboardMetrics {
  leads: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  deals: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  organizations?: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  revenue: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  activities: { // Note: Now tracks unique tasks specifically, deduplicating task creation/update events
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  projects?: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
}

export interface PipelineStage {
  stage: string
  count: number
  percentage: number
  color: string
}

export interface DashboardTask {
  id: string
  title: string
  priority: 'Normal' | 'High' | 'Urgent'
  dueDate: string | null
  assignedTo: string | null
  status: 'pending' | 'in_progress' | 'completed'
  leadId?: string
}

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
  pipelineStages: PipelineStage[]
  recentTasks: DashboardTask[]
  recentLeads: LeadRow[]
  teamMembers?: UserRow[]
  systemAnalytics?: SystemAnalyticsData[]
  systemActivity?: SystemActivity[]
  leadActivities?: LeadActivity[]
  pipelineAnalytics?: PipelineAnalyticsData[]
}

/**
 * Dashboard service for role-based data aggregation
 */
export class DashboardService {
  private user: CrmUserProfile | null

  constructor(user: CrmUserProfile | null) {
    this.user = user
  }

  /**
   * Get dashboard data based on user role and permissions
   */
  async getDashboardData(): Promise<DashboardData> {
    if (!this.user) {
      throw new Error('User not authenticated')
    }

    // For managers, get leads with agent info, otherwise get regular leads
    const recentLeadsPromise = this.user.role === 'manager'
      ? this.getRecentLeadsWithAgentInfo()
      : this.getRecentLeads()

    const [metrics, pipelineStages, recentTasks, recentLeads, teamMembers, systemAnalytics, systemActivity, leadActivities, pipelineAnalytics] = await Promise.all([
      this.getMetrics(),
      this.getPipelineStages(),
      this.getRecentTasks(),
      recentLeadsPromise,
      this.getTeamMembers(),
      this.getSystemAnalytics(),
      this.getSystemActivity(),
      this.getLeadActivities(),
      this.getPipelineAnalytics()
    ])

    return {
      metrics,
      pipelineStages,
      recentTasks,
      recentLeads,
      teamMembers,
      systemAnalytics,
      systemActivity,
      leadActivities,
      pipelineAnalytics
    }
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
    return this.getPipelineAnalytics(startYear, startMonth, endYear, endMonth)
  }

  /**
   * Get metrics based on user role
   */
  private async getMetrics(): Promise<DashboardMetrics> {
    switch (this.user?.role) {
      case 'administrator':
        return await this.getAdministratorMetrics()
      case 'organization':
        return await this.getOrganizationMetrics()
      case 'manager':
        return await this.getManagerMetrics()
      case 'agent':
        return await this.getAgentMetrics()
      default:
        return this.getDefaultMetrics()
    }
  }

  /**
   * Administrator metrics - Organization and system level data
   */
  private async getAdministratorMetrics(): Promise<DashboardMetrics> {
    const now = new Date()
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
    const lastMonthStart = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)
    const lastMonthEnd = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)

    // Get last month date range for trend calculation
    const lastMonthStartISO = lastMonthStart.toISOString()
    const lastMonthEndISO = new Date(lastMonthEnd.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString() // End of last day

    // Use count queries to get real totals (not limited to 1000)
    // For administrator: count all leads excluding deals, and all deals
    const [totalLeadsResult, totalDealsResult, totalOrgsResult, totalManagersResult, totalAgentsResult, totalProjectsResult] = await Promise.all([
      // Count leads excluding deals (is_deal is null or false)
      supabase.from('leads').select('id', { count: 'exact', head: true })
        .or('is_deal.is.null,is_deal.eq.false'),
      // Count all deals (is_deal = true)
      supabase.from('leads').select('id', { count: 'exact', head: true })
        .eq('is_deal', true),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'organization'),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'manager'),
      supabase.from('users').select('id', { count: 'exact', head: true }).in('role', ['agent', 'independent_agent', 'channel_partner']),
      supabase.from('projects').select('id', { count: 'exact', head: true }).or('is_hidden.is.null,is_hidden.eq.false')
    ])

    const totalLeads = totalLeadsResult.count || 0
    const totalDeals = totalDealsResult.count || 0
    const totalOrgs = totalOrgsResult.count || 0
    const totalManagers = totalManagersResult.count || 0
    const totalAgents = totalAgentsResult.count || 0
    const totalProjects = totalProjectsResult.count || 0

    // Get last month counts using count queries with date filters
    const [lastMonthLeadsResult, lastMonthDealsResult, lastMonthOrgsResult, lastMonthManagersResult, lastMonthAgentsResult, lastMonthProjectsResult] = await Promise.all([
      // Count last month leads excluding deals
      supabase.from('leads')
        .select('id', { count: 'exact', head: true })
        .or('is_deal.is.null,is_deal.eq.false')
        .gte('created_at', lastMonthStartISO)
        .lte('created_at', lastMonthEndISO),
      // Count last month deals
      supabase.from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('is_deal', true)
        .gte('created_at', lastMonthStartISO)
        .lte('created_at', lastMonthEndISO),
      supabase.from('users')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'organization')
        .gte('created_at', lastMonthStartISO)
        .lte('created_at', lastMonthEndISO),
      supabase.from('users')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'manager')
        .gte('created_at', lastMonthStartISO)
        .lte('created_at', lastMonthEndISO),
      supabase.from('users')
        .select('id', { count: 'exact', head: true })
        .in('role', ['agent', 'independent_agent', 'channel_partner'])
        .gte('created_at', lastMonthStartISO)
        .lte('created_at', lastMonthEndISO),
      supabase.from('projects')
        .select('id', { count: 'exact', head: true })
        .or('is_hidden.is.null,is_hidden.eq.false')
        .gte('created_at', lastMonthStartISO)
        .lte('created_at', lastMonthEndISO)
    ])

    const lastMonthLeads = lastMonthLeadsResult.count || 0
    const lastMonthDeals = lastMonthDealsResult.count || 0
    const lastMonthOrgs = lastMonthOrgsResult.count || 0
    const lastMonthManagers = lastMonthManagersResult.count || 0
    const lastMonthAgents = lastMonthAgentsResult.count || 0
    const lastMonthProjects = lastMonthProjectsResult.count || 0

    // Log errors if any
    if (totalLeadsResult.error) console.error('Error fetching total leads count:', totalLeadsResult.error)
    if (totalDealsResult.error) console.error('Error fetching total deals count:', totalDealsResult.error)
    if (totalOrgsResult.error) console.error('Error fetching total organizations count:', totalOrgsResult.error)
    if (totalManagersResult.error) console.error('Error fetching total managers count:', totalManagersResult.error)
    if (totalAgentsResult.error) console.error('Error fetching total agents count:', totalAgentsResult.error)
    if (totalProjectsResult.error) console.error('Error fetching total projects count:', totalProjectsResult.error)
    if (lastMonthLeadsResult.error) console.error('Error fetching last month leads count:', lastMonthLeadsResult.error)
    if (lastMonthDealsResult.error) console.error('Error fetching last month deals count:', lastMonthDealsResult.error)
    if (lastMonthOrgsResult.error) console.error('Error fetching last month organizations count:', lastMonthOrgsResult.error)
    if (lastMonthManagersResult.error) console.error('Error fetching last month managers count:', lastMonthManagersResult.error)
    if (lastMonthAgentsResult.error) console.error('Error fetching last month agents count:', lastMonthAgentsResult.error)
    if (lastMonthProjectsResult.error) console.error('Error fetching last month projects count:', lastMonthProjectsResult.error)

    return {
      leads: this.calculateTrend(totalLeads, lastMonthLeads),
      deals: this.calculateTrend(totalDeals, lastMonthDeals),
      organizations: this.calculateTrend(totalOrgs, lastMonthOrgs),
      revenue: this.calculateTrend(totalManagers, lastMonthManagers),
      activities: this.calculateTrend(totalAgents, lastMonthAgents),
      projects: this.calculateTrend(totalProjects, lastMonthProjects)
    }
  }

  /**
   * Organization metrics - Organization level data
   */
  private async getOrganizationMetrics(): Promise<DashboardMetrics> {
    // Get all-time lead count using count query (handles all leads, not limited to 1000)
    // Exclude deals from lead count (only count leads where is_deal is false or null)
    let countQuery = supabase.from('leads').select('id', { count: 'exact', head: true })
      .or('is_deal.is.null,is_deal.eq.false')

    // Apply the same filters as buildLeadsQuery for count
    switch (this.user?.role) {
      case 'organization':
        countQuery = countQuery.eq('organization_id', this.user.id)
        break
      case 'manager': {
        const { data: managerAgents } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', this.user.id)
          .eq('role', 'agent')

        const agentIds = managerAgents?.map(agent => agent.id) || []
        if (agentIds.length > 0) {
          countQuery = countQuery.in('assigned_to', agentIds)
        } else {
          countQuery = countQuery.eq('id', 'no-agents-for-manager')
        }
        break
      }
      case 'agent':
      case 'independent_agent':
      case 'channel_partner':
        countQuery = countQuery.eq('assigned_to', this.user.id)
        break
    }

    const { count: totalLeads, error: countError } = await countQuery

    // Debug logging to verify count query result
    console.log('🔍 Dashboard Lead Count Debug:', {
      role: this.user?.role,
      organizationId: this.user?.id,
      countFromQuery: totalLeads,
      countError: countError
    })

    // Also get leads data for other calculations (deals, revenue, etc.)
    const leadsQuery = await this.buildLeadsQuery()
    const { data: leadsData, error: leadsError } = await leadsQuery

    if (countError) {
      console.error('Error fetching lead count:', countError)
      // Don't return default metrics if only count fails - we can still use data query
    }

    if (leadsError) {
      console.error('Error fetching leads data:', leadsError)
      if (countError) {
        // Both queries failed, return default
        return this.getDefaultMetrics()
      }
    }

    const leads = leadsData || []
    const now = new Date()
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
    const lastMonthStart = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)
    const lastMonthEnd = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)

    // Use count query result for all-time leads (handles all leads, not just first 1000)
    // If count is null/undefined, fall back to data query length (but log warning)
    const allTimeLeads = totalLeads !== null && totalLeads !== undefined
      ? totalLeads
      : (leads.length || 0)

    if (totalLeads === null || totalLeads === undefined) {
      console.warn('⚠️ Lead count query returned null/undefined, using data query length:', leads.length)
    }

    console.log('✅ Final all-time lead count being used:', allTimeLeads)

    // Calculate total leads at end of last month (for trend comparison)
    const lastMonthTotalLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt <= lastMonthEnd
    }).length

    // Get all-time deal count using count query (handles all deals, not limited to 1000)
    let dealCountQuery = supabase.from('leads').select('id', { count: 'exact', head: true })
      .eq('is_deal', true)

    // Apply the same filters as buildLeadsQuery for deal count
    switch (this.user?.role) {
      case 'organization':
        dealCountQuery = dealCountQuery.eq('organization_id', this.user.id)
        break
      case 'manager': {
        const { data: managerAgents } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', this.user.id)
          .eq('role', 'agent')

        const agentIds = managerAgents?.map(agent => agent.id) || []
        if (agentIds.length > 0) {
          dealCountQuery = dealCountQuery.in('assigned_to', agentIds)
        } else {
          dealCountQuery = dealCountQuery.eq('id', 'no-agents-for-manager')
        }
        break
      }
      case 'agent':
      case 'independent_agent':
      case 'channel_partner':
        dealCountQuery = dealCountQuery.eq('assigned_to', this.user.id)
        break
    }

    const { count: totalDeals, error: dealCountError } = await dealCountQuery

    // Get last month deals count using count query with date filters
    const lastMonthStartISO = lastMonthStart.toISOString()
    const lastMonthEndISO = new Date(lastMonthEnd.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString()

    let lastMonthDealCountQuery = supabase.from('leads').select('id', { count: 'exact', head: true })
      .eq('is_deal', true)
      .gte('created_at', lastMonthStartISO)
      .lte('created_at', lastMonthEndISO)

    // Apply the same filters for last month deals
    switch (this.user?.role) {
      case 'organization':
        lastMonthDealCountQuery = lastMonthDealCountQuery.eq('organization_id', this.user.id)
        break
      case 'manager': {
        const { data: managerAgents } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', this.user.id)
          .eq('role', 'agent')

        const agentIds = managerAgents?.map(agent => agent.id) || []
        if (agentIds.length > 0) {
          lastMonthDealCountQuery = lastMonthDealCountQuery.in('assigned_to', agentIds)
        } else {
          lastMonthDealCountQuery = lastMonthDealCountQuery.eq('id', 'no-agents-for-manager')
        }
        break
      }
      case 'agent':
        lastMonthDealCountQuery = lastMonthDealCountQuery.eq('assigned_to', this.user.id)
        break
    }

    const { count: lastMonthDealsCount, error: lastMonthDealCountError } = await lastMonthDealCountQuery

    if (dealCountError) {
      console.error('Error fetching deal count:', dealCountError)
    }
    if (lastMonthDealCountError) {
      console.error('Error fetching last month deal count:', lastMonthDealCountError)
    }

    // Use count query result for deals (handles all deals, not just first 1000)
    const deals = totalDeals !== null && totalDeals !== undefined ? totalDeals : (leads.filter(lead => lead.is_deal === true).length || 0)
    const lastMonthDeals = lastMonthDealsCount !== null && lastMonthDealsCount !== undefined ? lastMonthDealsCount : (leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd && lead.is_deal === true
    }).length || 0)

    if (totalDeals === null || totalDeals === undefined) {
      console.warn('⚠️ Deal count query returned null/undefined, using data query filter length')
    }

    console.log('✅ Final deal count being used:', deals)

    // Calculate revenue based on actual deal values
    const dealsWithValue = leads.filter(lead => lead.is_deal === true && lead.deal_value)
    const estimatedRevenue = dealsWithValue.reduce((sum, lead) => sum + (lead.deal_value || 0), 0)

    const lastMonthDealsWithValue = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd &&
        lead.is_deal === true && lead.deal_value
    })
    const lastMonthRevenue = lastMonthDealsWithValue.reduce((sum, lead) => sum + (lead.deal_value || 0), 0)

    // Calculate tasks (count unique tasks, not all task events)
    // Only count open tasks (task_status === 'open')
    const { data: taskEvents } = await supabase
      .from('timeline_events')
      .select('id, created_at, lead_id, metadata, event_subtype')
      .eq('organization_id', this.user?.id)
      .eq('event_type', 'task')
      .in('event_subtype', ['task_created', 'task_updated'])

    // Deduplicate tasks by lead_id + task metadata to count unique tasks
    const uniqueTasks = new Map()
    taskEvents?.forEach(event => {
      const taskId = `${event.lead_id}-${event.metadata?.task_subject || event.id}`
      // Keep the most recent event for each task (prefer task_updated over task_created)
      if (!uniqueTasks.has(taskId) || event.event_subtype === 'task_updated') {
        uniqueTasks.set(taskId, event)
      }
    })

    // Filter to only count open tasks
    const openTasks = Array.from(uniqueTasks.values()).filter(event => {
      const metadata = event.metadata as { task_status?: string } | null
      return metadata?.task_status === 'open'
    })

    const activities = openTasks.length || 0
    const lastMonthActivities = openTasks.filter(event => {
      const createdAt = new Date(event.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd
    }).length || 0

    // Get project counts for organization
    const { count: totalProjects } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', this.user?.id)
      .or('is_hidden.is.null,is_hidden.eq.false')

    const { count: lastMonthProjects } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', this.user?.id)
      .or('is_hidden.is.null,is_hidden.eq.false')
      .gte('created_at', lastMonthStartISO)
      .lte('created_at', lastMonthEndISO)

    return {
      leads: this.calculateTrend(allTimeLeads, lastMonthTotalLeads),
      deals: this.calculateTrend(deals, lastMonthDeals),
      revenue: this.calculateTrend(estimatedRevenue, lastMonthRevenue),
      activities: this.calculateTrend(activities, lastMonthActivities),
      projects: this.calculateTrend(totalProjects || 0, lastMonthProjects || 0)
    }
  }

  /**
   * Manager metrics - Team level data
   */
  private async getManagerMetrics(): Promise<DashboardMetrics> {
    // Get team members under this manager
    const { data: teamMembers, error: teamError } = await supabase
      .from('users')
      .select('id')
      .eq('parent_id', this.user?.id)
      .eq('role', 'agent')

    if (teamError) {
      console.error('Error fetching team members:', teamError)
      return this.getDefaultMetrics()
    }

    const agentIds = teamMembers?.map(agent => agent.id) || []

    if (agentIds.length === 0) {
      // If manager has no agents, return empty metrics
      return this.getDefaultMetrics()
    }

    // Get all-time lead count using count query (handles all leads, not limited to 1000)
    // Exclude deals from lead count (only count leads where is_deal is false or null)
    const { count: totalLeads, error: countError } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .in('assigned_to', agentIds)
      .or('is_deal.is.null,is_deal.eq.false')

    // Debug logging to verify count query result
    console.log('🔍 Manager Dashboard Lead Count Debug:', {
      managerId: this.user?.id,
      agentIds: agentIds.length,
      countFromQuery: totalLeads,
      countError: countError
    })

    if (countError) {
      console.error('Error fetching lead count:', countError)
    }

    // Also get leads data for other calculations (deals, revenue, etc.)
    let leadsQuery = supabase.from('leads').select('*')
    leadsQuery = leadsQuery.in('assigned_to', agentIds)

    const { data: leadsData, error: leadsError } = await leadsQuery

    if (leadsError) {
      console.error('Error fetching leads data:', leadsError)
      if (countError) {
        // Both queries failed, return default
        return this.getDefaultMetrics()
      }
    }

    const leads = leadsData || []
    const now = new Date()
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
    const lastMonthStart = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)
    const lastMonthEnd = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)

    // Use count query result for all-time leads (handles all leads, not just first 1000)
    // If count is null/undefined, fall back to data query length (but log warning)
    const allTimeLeads = totalLeads !== null && totalLeads !== undefined
      ? totalLeads
      : (leads.length || 0)

    if (totalLeads === null || totalLeads === undefined) {
      console.warn('⚠️ Manager Lead count query returned null/undefined, using data query length:', leads.length)
    }

    console.log('✅ Manager Final all-time lead count being used:', allTimeLeads)

    // Calculate total leads at end of last month (for trend comparison)
    const lastMonthTotalLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt <= lastMonthEnd
    }).length

    // Get all-time deal count using count query (handles all deals, not limited to 1000)
    const { count: totalDeals, error: dealCountError } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .in('assigned_to', agentIds)
      .eq('is_deal', true)

    // Get last month deals count using count query with date filters
    const lastMonthStartISO = lastMonthStart.toISOString()
    const lastMonthEndISO = new Date(lastMonthEnd.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString()

    const { count: lastMonthDealsCount, error: lastMonthDealCountError } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .in('assigned_to', agentIds)
      .eq('is_deal', true)
      .gte('created_at', lastMonthStartISO)
      .lte('created_at', lastMonthEndISO)

    if (dealCountError) {
      console.error('Error fetching manager deal count:', dealCountError)
    }
    if (lastMonthDealCountError) {
      console.error('Error fetching manager last month deal count:', lastMonthDealCountError)
    }

    // Use count query result for deals (handles all deals, not just first 1000)
    const deals = totalDeals !== null && totalDeals !== undefined ? totalDeals : (leads.filter(lead => lead.is_deal === true).length || 0)
    const lastMonthDeals = lastMonthDealsCount !== null && lastMonthDealsCount !== undefined ? lastMonthDealsCount : (leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd && lead.is_deal === true
    }).length || 0)

    if (totalDeals === null || totalDeals === undefined) {
      console.warn('⚠️ Manager Deal count query returned null/undefined, using data query filter length')
    }

    console.log('✅ Manager Final deal count being used:', deals)

    // Calculate revenue based on actual deal values
    const dealsWithValue = leads.filter(lead => lead.is_deal === true && lead.deal_value)
    const estimatedRevenue = dealsWithValue.reduce((sum, lead) => sum + (lead.deal_value || 0), 0)

    const lastMonthDealsWithValue = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd &&
        lead.is_deal === true && lead.deal_value
    })
    const lastMonthRevenue = lastMonthDealsWithValue.reduce((sum, lead) => sum + (lead.deal_value || 0), 0)

    // Calculate tasks (count unique tasks for agents under this manager)
    // Only count open tasks (task_status === 'open')
    // Get tasks CREATED by team or ASSIGNED to team
    const { data: taskEvents } = await supabase
      .from('timeline_events')
      .select('id, created_at, lead_id, metadata, event_subtype')
      .or(`agent_id.in.(${agentIds.join(',')}),metadata->>assigned_to.in.(${agentIds.join(',')})`)
      .eq('event_type', 'task')
      .in('event_subtype', ['task_created', 'task_updated'])

    // Deduplicate tasks by lead_id + task metadata to count unique tasks
    const uniqueTasks = new Map()
    taskEvents?.forEach(event => {
      const taskId = `${event.lead_id}-${event.metadata?.task_subject || event.id}`
      // Keep the most recent event for each task (prefer task_updated over task_created)
      if (!uniqueTasks.has(taskId) || event.event_subtype === 'task_updated') {
        uniqueTasks.set(taskId, event)
      }
    })

    // Filter to only count open tasks
    const openTasks = Array.from(uniqueTasks.values()).filter(event => {
      const metadata = event.metadata as { task_status?: string } | null
      return metadata?.task_status === 'open'
    })

    const activities = openTasks.length || 0
    const lastMonthActivities = openTasks.filter(event => {
      const createdAt = new Date(event.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd
    }).length || 0

    // Get project counts for manager's organization
    const organizationId = this.user?.organization_id || this.user?.id

    // Get project counts for manager's organization
    const { count: totalProjects } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .or('is_hidden.is.null,is_hidden.eq.false')

    const { count: lastMonthProjects } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .or('is_hidden.is.null,is_hidden.eq.false')
      .gte('created_at', lastMonthStartISO)
      .lte('created_at', lastMonthEndISO)

    return {
      leads: this.calculateTrend(allTimeLeads, lastMonthTotalLeads),
      deals: this.calculateTrend(deals, lastMonthDeals),
      revenue: this.calculateTrend(estimatedRevenue, lastMonthRevenue),
      activities: this.calculateTrend(activities, lastMonthActivities),
      projects: this.calculateTrend(totalProjects || 0, lastMonthProjects || 0)
    }
  }

  /**
   * Agent metrics - Personal level data
   */
  private async getAgentMetrics(): Promise<DashboardMetrics> {
    // Get all-time lead count using count query (handles all leads, not limited to 1000)
    // Exclude deals from lead count (only count leads where is_deal is false or null)
    const { count: totalLeads, error: countError } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('assigned_to', this.user?.id)
      .or('is_deal.is.null,is_deal.eq.false')

    // Debug logging to verify count query result
    console.log('🔍 Agent Dashboard Lead Count Debug:', {
      agentId: this.user?.id,
      countFromQuery: totalLeads,
      countError: countError
    })

    if (countError) {
      console.error('Error fetching lead count:', countError)
    }

    // Also get leads data for other calculations (deals, revenue, etc.)
    const leadsQuery = await this.buildLeadsQuery()
    const { data: leadsData, error: leadsError } = await leadsQuery

    if (leadsError) {
      console.error('Error fetching leads data:', leadsError)
      if (countError) {
        // Both queries failed, return default
        return this.getDefaultMetrics()
      }
    }

    const leads = leadsData || []
    const now = new Date()
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
    const lastMonthStart = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)
    const lastMonthEnd = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)

    // Use count query result for all-time leads (handles all leads, not just first 1000)
    // If count is null/undefined, fall back to data query length (but log warning)
    const allTimeLeads = totalLeads !== null && totalLeads !== undefined
      ? totalLeads
      : (leads.length || 0)

    if (totalLeads === null || totalLeads === undefined) {
      console.warn('⚠️ Agent Lead count query returned null/undefined, using data query length:', leads.length)
    }

    console.log('✅ Agent Final all-time lead count being used:', allTimeLeads)

    // Calculate total leads at end of last month (for trend comparison)
    const lastMonthTotalLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt <= lastMonthEnd
    }).length

    // Get all-time deal count using count query (handles all deals, not limited to 1000)
    const { count: totalDeals, error: dealCountError } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('assigned_to', this.user?.id)
      .eq('is_deal', true)

    // Get last month deals count using count query with date filters
    const lastMonthStartISO = lastMonthStart.toISOString()
    const lastMonthEndISO = new Date(lastMonthEnd.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString()

    const { count: lastMonthDealsCount, error: lastMonthDealCountError } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('assigned_to', this.user?.id)
      .eq('is_deal', true)
      .gte('created_at', lastMonthStartISO)
      .lte('created_at', lastMonthEndISO)

    if (dealCountError) {
      console.error('Error fetching agent deal count:', dealCountError)
    }
    if (lastMonthDealCountError) {
      console.error('Error fetching agent last month deal count:', lastMonthDealCountError)
    }

    // Use count query result for deals (handles all deals, not just first 1000)
    const deals = totalDeals !== null && totalDeals !== undefined ? totalDeals : (leads.filter(lead => lead.is_deal === true).length || 0)
    const lastMonthDeals = lastMonthDealsCount !== null && lastMonthDealsCount !== undefined ? lastMonthDealsCount : (leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd && lead.is_deal === true
    }).length || 0)

    if (totalDeals === null || totalDeals === undefined) {
      console.warn('⚠️ Agent Deal count query returned null/undefined, using data query filter length')
    }

    console.log('✅ Agent Final deal count being used:', deals)

    // Calculate revenue based on actual deal values
    const dealsWithValue = leads.filter(lead => lead.is_deal === true && lead.deal_value)
    const estimatedRevenue = dealsWithValue.reduce((sum, lead) => sum + (lead.deal_value || 0), 0)

    const lastMonthDealsWithValue = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd &&
        lead.is_deal === true && lead.deal_value
    })
    const lastMonthRevenue = lastMonthDealsWithValue.reduce((sum, lead) => sum + (lead.deal_value || 0), 0)

    // Calculate tasks (count unique tasks for this agent)
    // Only count open tasks (task_status === 'open')
    // Get tasks CREATED by or ASSIGNED to this agent
    const { data: taskEvents } = await supabase
      .from('timeline_events')
      .select('id, created_at, lead_id, metadata, event_subtype')
      .or(`agent_id.eq.${this.user?.id},metadata->>assigned_to.eq.${this.user?.id}`)
      .eq('event_type', 'task')
      .in('event_subtype', ['task_created', 'task_updated'])

    // Deduplicate tasks by lead_id + task metadata to count unique tasks
    const uniqueTasks = new Map()
    taskEvents?.forEach(event => {
      const taskId = `${event.lead_id}-${event.metadata?.task_subject || event.id}`
      // Keep the most recent event for each task (prefer task_updated over task_created)
      if (!uniqueTasks.has(taskId) || event.event_subtype === 'task_updated') {
        uniqueTasks.set(taskId, event)
      }
    })

    // Filter to only count open tasks
    const openTasks = Array.from(uniqueTasks.values()).filter(event => {
      const metadata = event.metadata as { task_status?: string } | null
      return metadata?.task_status === 'open'
    })

    const activities = openTasks.length || 0
    const lastMonthActivities = openTasks.filter(event => {
      const createdAt = new Date(event.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd
    }).length || 0

    // Get assigned project counts for agent
    const { count: totalProjects } = await supabase
      .from('project_agents')
      .select('id', { count: 'exact', head: true })
      .eq('agent_id', this.user?.id)
      .eq('is_active', true)

    const { count: lastMonthProjects } = await supabase
      .from('project_agents')
      .select('id', { count: 'exact', head: true })
      .eq('agent_id', this.user?.id)
      .eq('is_active', true)
      .gte('created_at', lastMonthStartISO)
      .lte('created_at', lastMonthEndISO)

    return {
      leads: this.calculateTrend(allTimeLeads, lastMonthTotalLeads),
      deals: this.calculateTrend(deals, lastMonthDeals),
      revenue: this.calculateTrend(estimatedRevenue, lastMonthRevenue),
      activities: this.calculateTrend(activities, lastMonthActivities),
      projects: this.calculateTrend(totalProjects || 0, lastMonthProjects || 0)
    }
  }

  /**
   * Get pipeline stages based on lead statuses
   */
  private async getPipelineStages(): Promise<PipelineStage[]> {
    const leadsQuery = await this.buildLeadsQuery()
    const { data: leadsData, error } = await leadsQuery

    if (error || !leadsData) {
      return this.getDefaultPipelineStages()
    }

    const statusCounts = leadsData.reduce((acc, lead) => {
      const status = lead.status || 'Not Contacted'
      acc[status] = (acc[status] || 0) + 1
      return acc
    }, {} as Record<string, number>)

    const total = leadsData.length
    const stages: PipelineStage[] = [
      { stage: 'Not Contacted', count: statusCounts['Not Contacted'] || 0, percentage: 0, color: 'bg-neutral-200' },
      { stage: 'Attempted to Contact', count: statusCounts['Attempted to Contact'] || 0, percentage: 0, color: 'bg-warning-light' },
      { stage: 'Contacted', count: statusCounts['Contacted'] || 0, percentage: 0, color: 'bg-primary-100' },
      { stage: 'Qualified', count: statusCounts['Qualified'] || 0, percentage: 0, color: 'bg-success-light' },
      { stage: 'Unqualified', count: statusCounts['Unqualified'] || 0, percentage: 0, color: 'bg-error-light' },
      { stage: 'Lost Lead', count: statusCounts['Lost Lead'] || 0, percentage: 0, color: 'bg-neutral-200' }
    ]

    return stages.map(stage => ({
      ...stage,
      percentage: total > 0 ? Math.round((stage.count / total) * 100) : 0
    }))
  }

  /**
   * Get recent tasks (mock data for now)
   */
  private async getRecentTasks(): Promise<DashboardTask[]> {
    // This would typically come from a tasks table
    // For now, we'll generate mock tasks based on recent leads
    const leadsQuery = await this.buildLeadsQuery()
    const { data: leadsData } = await leadsQuery

    if (!leadsData || leadsData.length === 0) {
      return []
    }

    const recentLeads = leadsData
      .filter(lead => lead.status === 'Not Contacted' || lead.status === 'Attempted to Contact')
      .slice(0, 5)

    return recentLeads.map((lead, index) => ({
      id: `task-${lead.id}`,
      title: `Follow up with ${lead.company || lead.full_name || 'Lead'}`,
      priority: lead.priority as 'Normal' | 'High' | 'Urgent' || 'Normal',
      dueDate: new Date(Date.now() + (index + 1) * 24 * 60 * 60 * 1000).toISOString(),
      assignedTo: this.user?.id || null,
      status: 'pending' as const,
      leadId: lead.id
    }))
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
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10)
  }

  /**
   * Get recent leads with agent assignment data for managers
   */
  private async getRecentLeadsWithAgentInfo(): Promise<LeadRow[]> {
    if (this.user?.role !== 'manager') {
      return []
    }

    // Get team members under this manager
    const { data: teamMembers, error: teamError } = await supabase
      .from('users')
      .select('id, name, email')
      .eq('parent_id', this.user.id)
      .eq('role', 'agent')

    if (teamError) {
      console.error('Error fetching team members:', teamError)
      return []
    }

    const agentIds = teamMembers?.map(agent => agent.id) || []

    if (agentIds.length === 0) {
      return []
    }

    // Get leads assigned to team members with agent info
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

    if (leadsError || !leadsData) {
      console.error('Error fetching leads with agent info:', leadsError)
      return []
    }

    return leadsData
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10) as unknown as LeadRow[]
  }

  /**
   * Get team members based on user role
   */
  private async getTeamMembers(): Promise<UserRow[] | undefined> {
    if (this.user?.role === 'agent') {
      return undefined // Agents don't see team members
    }

    let query = supabase.from('users').select('*')

    switch (this.user?.role) {
      case 'administrator':
        // Administrator sees Organizations only
        query = query.eq('role', 'organization')
        break
      case 'organization':
        // Organization sees users in their organization (no limit to show all managers and agents)
        query = query.eq('organization_id', this.user.id)
        break
      case 'manager':
        // Manager sees users under them
        query = query.eq('parent_id', this.user.id)
        break
      default:
        return undefined
    }

    // Only apply limit for non-organization roles
    if (this.user?.role !== 'organization') {
      query = query.limit(10)
    }

    const { data, error } = await query

    if (error) {
      console.error('Error fetching team members:', error)
      return undefined
    }

    return data || []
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
      case 'manager': {
        // Manager sees leads assigned to their agents
        const { data: managerAgents } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', this.user.id)
          .eq('role', 'agent')

        const agentIds = managerAgents?.map(agent => agent.id) || []
        if (agentIds.length > 0) {
          query = query.in('assigned_to', agentIds)
        } else {
          // If manager has no agents, return empty result
          query = query.eq('id', 'no-agents-for-manager')
        }
        break
      }
      case 'agent':
        // Agent sees only leads assigned to them
        query = query.eq('assigned_to', this.user.id)
        break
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
   * Calculate trend percentage and direction
   */
  private calculateTrend(current: number, previous: number): {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  } {
    const trend = previous === 0 ? 0 : Math.round(((current - previous) / previous) * 100)

    return {
      total: current,
      trend: Math.abs(trend),
      trendDirection: trend > 0 ? 'up' : trend < 0 ? 'down' : 'neutral'
    }
  }

  /**
   * Get default metrics when data is unavailable
   */
  private getDefaultMetrics(): DashboardMetrics {
    return {
      leads: { total: 0, trend: 0, trendDirection: 'neutral' },
      deals: { total: 0, trend: 0, trendDirection: 'neutral' },
      revenue: { total: 0, trend: 0, trendDirection: 'neutral' },
      activities: { total: 0, trend: 0, trendDirection: 'neutral' },
      projects: { total: 0, trend: 0, trendDirection: 'neutral' }
    }
  }

  /**
   * Get default pipeline stages when data is unavailable
   */
  private getDefaultPipelineStages(): PipelineStage[] {
    return [
      { stage: 'Not Contacted', count: 0, percentage: 0, color: 'bg-neutral-200' },
      { stage: 'Attempted to Contact', count: 0, percentage: 0, color: 'bg-warning-light' },
      { stage: 'Contacted', count: 0, percentage: 0, color: 'bg-primary-100' },
      { stage: 'Qualified', count: 0, percentage: 0, color: 'bg-success-light' },
      { stage: 'Unqualified', count: 0, percentage: 0, color: 'bg-error-light' },
      { stage: 'Lost Lead', count: 0, percentage: 0, color: 'bg-neutral-200' }
    ]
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

  private async getPipelineAnalytics(startYear?: number, startMonth?: number, endYear?: number, endMonth?: number): Promise<PipelineAnalyticsData[] | undefined> {
    // Only show pipeline analytics for agents, managers, and organizations
    if (this.user?.role === 'administrator') {
      return undefined
    }

    try {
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
            // Get agent IDs for this manager
            const { data: managerAgents } = await supabase
              .from('users')
              .select('id')
              .eq('parent_id', this.user.id)
              .eq('role', 'agent')

            const agentIds = managerAgents?.map(agent => agent.id) || []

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
          organizations!inner(name)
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

/**
 * Hook to use dashboard service
 */
export function useDashboardService(user: CrmUserProfile | null) {
  return new DashboardService(user)
}

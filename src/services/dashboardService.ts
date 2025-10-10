import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { Database } from '../../supabase/types/database.types'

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
  revenue: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  activities: {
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
  subAdmins: number
  users: number
  leads: number
}

export interface SystemActivity {
  id: string
  message: string
  timestamp: string
  icon: string
  color: string
}

export interface DashboardData {
  metrics: DashboardMetrics
  pipelineStages: PipelineStage[]
  recentTasks: DashboardTask[]
  recentLeads: LeadRow[]
  teamMembers?: UserRow[]
  systemAnalytics?: SystemAnalyticsData[]
  systemActivity?: SystemActivity[]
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

    const [metrics, pipelineStages, recentTasks, recentLeads, teamMembers, systemAnalytics, systemActivity] = await Promise.all([
      this.getMetrics(),
      this.getPipelineStages(),
      this.getRecentTasks(),
      this.getRecentLeads(),
      this.getTeamMembers(),
      this.getSystemAnalytics(),
      this.getSystemActivity()
    ])

    return {
      metrics,
      pipelineStages,
      recentTasks,
      recentLeads,
      teamMembers,
      systemAnalytics,
      systemActivity
    }
  }

  /**
   * Get metrics based on user role
   */
  private async getMetrics(): Promise<DashboardMetrics> {
    switch (this.user?.role) {
      case 'administrator':
        return await this.getAdministratorMetrics()
      case 'super_admin':
        return await this.getSuperAdminMetrics()
      case 'sub_admin':
        return await this.getSubAdminMetrics()
      case 'user':
        return await this.getUserMetrics()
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

    // Get all leads across all organizations
    const { data: allLeads, error: leadsError } = await supabase
      .from('leads')
      .select('id, created_at, status, organization_id')

    // Get all organizations (super_admins)
    const { data: organizations, error: orgError } = await supabase
      .from('users')
      .select('id, created_at')
      .eq('role', 'super_admin')

    // Get all sub_admins
    const { data: subAdmins, error: subAdminError } = await supabase
      .from('users')
      .select('id, created_at')
      .eq('role', 'sub_admin')

    // Get all users
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id, created_at')
      .eq('role', 'user')

    if (leadsError || orgError || subAdminError || usersError) {
      console.error('Error fetching administrator metrics:', { leadsError, orgError, subAdminError, usersError })
      return this.getDefaultMetrics()
    }

    const leads = allLeads || []
    const orgs = organizations || []
    const subAdminsList = subAdmins || []
    const usersList = users || []
    
    // Calculate current month leads
    const currentMonthLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= new Date(now.getFullYear(), now.getMonth(), 1)
    }).length

    // Calculate last month leads
    const lastMonthLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)
    }).length

    // Calculate current month organizations
    const currentMonthOrgs = orgs.filter(org => {
      const createdAt = new Date(org.created_at)
      return createdAt >= new Date(now.getFullYear(), now.getMonth(), 1)
    }).length

    // Calculate last month organizations
    const lastMonthOrgs = orgs.filter(org => {
      const createdAt = new Date(org.created_at)
      return createdAt >= lastMonthStart && createdAt <= new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)
    }).length

    // Calculate current month sub_admins
    const currentMonthSubAdmins = subAdminsList.filter(subAdmin => {
      const createdAt = new Date(subAdmin.created_at)
      return createdAt >= new Date(now.getFullYear(), now.getMonth(), 1)
    }).length

    // Calculate last month sub_admins
    const lastMonthSubAdmins = subAdminsList.filter(subAdmin => {
      const createdAt = new Date(subAdmin.created_at)
      return createdAt >= lastMonthStart && createdAt <= new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)
    }).length

    // Calculate current month users
    const currentMonthUsers = usersList.filter(user => {
      const createdAt = new Date(user.created_at)
      return createdAt >= new Date(now.getFullYear(), now.getMonth(), 1)
    }).length

    // Calculate last month users
    const lastMonthUsers = usersList.filter(user => {
      const createdAt = new Date(user.created_at)
      return createdAt >= lastMonthStart && createdAt <= new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)
    }).length

    return {
      leads: this.calculateTrend(leads.length, lastMonthLeads), // Total Leads across all organizations
      deals: this.calculateTrend(orgs.length, lastMonthOrgs), // Total Organizations
      revenue: this.calculateTrend(subAdminsList.length, lastMonthSubAdmins), // Total Sub Admins
      activities: this.calculateTrend(usersList.length, lastMonthUsers) // Total Users
    }
  }

  /**
   * Super Admin metrics - Organization level data
   */
  private async getSuperAdminMetrics(): Promise<DashboardMetrics> {
    // Get leads for this organization
    const leadsQuery = this.buildLeadsQuery()
    const { data: leadsData, error: leadsError } = await leadsQuery

    if (leadsError) {
      console.error('Error fetching leads:', leadsError)
      return this.getDefaultMetrics()
    }

    const leads = leadsData || []
    const now = new Date()
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
    const lastMonthStart = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)
    const lastMonthEnd = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)

    // Calculate current month leads
    const currentMonthLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= new Date(now.getFullYear(), now.getMonth(), 1)
    }).length

    // Calculate last month leads
    const lastMonthLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd
    }).length

    // Calculate qualified leads (deals)
    const qualifiedLeads = leads.filter(lead => 
      lead.status === 'Qualified' || lead.status === 'Contacted'
    ).length

    const lastMonthQualified = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd && 
             (lead.status === 'Qualified' || lead.status === 'Contacted')
    }).length

    // Calculate revenue (mock calculation based on qualified leads)
    const estimatedRevenue = qualifiedLeads * 2500 // $2500 average deal value
    const lastMonthRevenue = lastMonthQualified * 2500

    // Calculate activities (leads with activity_time)
    const activities = leads.filter(lead => lead.activity_time).length
    const lastMonthActivities = leads.filter(lead => {
      const activityTime = lead.activity_time ? new Date(lead.activity_time) : null
      return activityTime && activityTime >= lastMonthStart && activityTime <= lastMonthEnd
    }).length

    return {
      leads: this.calculateTrend(currentMonthLeads, lastMonthLeads),
      deals: this.calculateTrend(qualifiedLeads, lastMonthQualified),
      revenue: this.calculateTrend(estimatedRevenue, lastMonthRevenue),
      activities: this.calculateTrend(activities, lastMonthActivities)
    }
  }

  /**
   * Sub Admin metrics - Team level data
   */
  private async getSubAdminMetrics(): Promise<DashboardMetrics> {
    // Get team members under this sub admin
    const { data: teamMembers, error: teamError } = await supabase
      .from('users')
      .select('id')
      .eq('parent_id', this.user?.id)

    if (teamError) {
      console.error('Error fetching team members:', teamError)
      return this.getDefaultMetrics()
    }

    const teamIds = teamMembers?.map(member => member.id) || []
    
    // Get leads assigned to team members (this would need a proper assignment system)
    const leadsQuery = this.buildLeadsQuery()
    const { data: leadsData, error: leadsError } = await leadsQuery

    if (leadsError) {
      console.error('Error fetching leads:', leadsError)
      return this.getDefaultMetrics()
    }

    const leads = leadsData || []
    const now = new Date()
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
    const lastMonthStart = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)
    const lastMonthEnd = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)

    // Calculate team metrics
    const currentMonthLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= new Date(now.getFullYear(), now.getMonth(), 1)
    }).length

    const lastMonthLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd
    }).length

    const qualifiedLeads = leads.filter(lead => 
      lead.status === 'Qualified' || lead.status === 'Contacted'
    ).length

    const lastMonthQualified = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd && 
             (lead.status === 'Qualified' || lead.status === 'Contacted')
    }).length

    const estimatedRevenue = qualifiedLeads * 2500
    const lastMonthRevenue = lastMonthQualified * 2500

    const activities = leads.filter(lead => lead.activity_time).length
    const lastMonthActivities = leads.filter(lead => {
      const activityTime = lead.activity_time ? new Date(lead.activity_time) : null
      return activityTime && activityTime >= lastMonthStart && activityTime <= lastMonthEnd
    }).length

    return {
      leads: this.calculateTrend(currentMonthLeads, lastMonthLeads),
      deals: this.calculateTrend(qualifiedLeads, lastMonthQualified),
      revenue: this.calculateTrend(estimatedRevenue, lastMonthRevenue),
      activities: this.calculateTrend(activities, lastMonthActivities)
    }
  }

  /**
   * User metrics - Personal level data
   */
  private async getUserMetrics(): Promise<DashboardMetrics> {
    // Get leads assigned to this user (this would need a proper assignment system)
    const leadsQuery = this.buildLeadsQuery()
    const { data: leadsData, error: leadsError } = await leadsQuery

    if (leadsError) {
      console.error('Error fetching leads:', leadsError)
      return this.getDefaultMetrics()
    }

    const leads = leadsData || []
    const now = new Date()
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
    const lastMonthStart = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1)
    const lastMonthEnd = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0)

    // Calculate personal metrics
    const currentMonthLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= new Date(now.getFullYear(), now.getMonth(), 1)
    }).length

    const lastMonthLeads = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd
    }).length

    const qualifiedLeads = leads.filter(lead => 
      lead.status === 'Qualified' || lead.status === 'Contacted'
    ).length

    const lastMonthQualified = leads.filter(lead => {
      const createdAt = new Date(lead.created_at)
      return createdAt >= lastMonthStart && createdAt <= lastMonthEnd && 
             (lead.status === 'Qualified' || lead.status === 'Contacted')
    }).length

    const estimatedRevenue = qualifiedLeads * 2500
    const lastMonthRevenue = lastMonthQualified * 2500

    const activities = leads.filter(lead => lead.activity_time).length
    const lastMonthActivities = leads.filter(lead => {
      const activityTime = lead.activity_time ? new Date(lead.activity_time) : null
      return activityTime && activityTime >= lastMonthStart && activityTime <= lastMonthEnd
    }).length

    return {
      leads: this.calculateTrend(currentMonthLeads, lastMonthLeads),
      deals: this.calculateTrend(qualifiedLeads, lastMonthQualified),
      revenue: this.calculateTrend(estimatedRevenue, lastMonthRevenue),
      activities: this.calculateTrend(activities, lastMonthActivities)
    }
  }

  /**
   * Get pipeline stages based on lead statuses
   */
  private async getPipelineStages(): Promise<PipelineStage[]> {
    const leadsQuery = this.buildLeadsQuery()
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
    const leadsQuery = this.buildLeadsQuery()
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

    const leadsQuery = this.buildLeadsQuery()
    const { data: leadsData, error } = await leadsQuery

    if (error || !leadsData) {
      return []
    }

    return leadsData
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10)
  }

  /**
   * Get team members based on user role
   */
  private async getTeamMembers(): Promise<UserRow[] | undefined> {
    if (this.user?.role === 'user') {
      return undefined // Users don't see team members
    }

    let query = supabase.from('users').select('*')

    switch (this.user?.role) {
      case 'administrator':
        // Administrator sees Super Admins (organizations) only
        query = query.eq('role', 'super_admin')
        break
      case 'super_admin':
        // Super Admin sees users in their organization
        query = query.eq('organization_id', this.user.id)
        break
      case 'sub_admin':
        // Sub Admin sees users under them
        query = query.eq('parent_id', this.user.id)
        break
      default:
        return undefined
    }

    const { data, error } = await query.limit(10)

    if (error) {
      console.error('Error fetching team members:', error)
      return undefined
    }

    return data || []
  }

  /**
   * Build leads query based on user role and permissions
   */
  private buildLeadsQuery() {
    const query = supabase.from('leads').select('*')

    switch (this.user?.role) {
      case 'administrator':
        // Administrator sees all leads
        break
      case 'super_admin':
        // Super Admin sees leads in their organization
        query.eq('organization_id', this.user.id)
        break
      case 'sub_admin':
        // Sub Admin sees leads in their organization
        query.eq('organization_id', this.user.organization_id)
        break
      case 'user':
        // User sees leads in their organization
        query.eq('organization_id', this.user.organization_id)
        break
    }

    return query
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
      activities: { total: 0, trend: 0, trendDirection: 'neutral' }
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
  private async getSystemAnalytics(): Promise<SystemAnalyticsData[] | undefined> {
    if (this.user?.role !== 'administrator') {
      return undefined
    }

    try {
      const now = new Date()
      const months = []
      
      // Generate last 6 months
      for (let i = 5; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const monthName = date.toLocaleDateString('en-US', { month: 'short' })
        months.push({ month: monthName, date })
      }

      const analyticsData: SystemAnalyticsData[] = []

      for (const { month, date } of months) {
        const monthStart = new Date(date.getFullYear(), date.getMonth(), 1)
        const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0)

        // Get organizations created in this month
        const { data: orgs } = await supabase
          .from('users')
          .select('id')
          .eq('role', 'super_admin')
          .gte('created_at', monthStart.toISOString())
          .lte('created_at', monthEnd.toISOString())

        // Get sub admins created in this month
        const { data: subAdmins } = await supabase
          .from('users')
          .select('id')
          .eq('role', 'sub_admin')
          .gte('created_at', monthStart.toISOString())
          .lte('created_at', monthEnd.toISOString())

        // Get users created in this month
        const { data: users } = await supabase
          .from('users')
          .select('id')
          .eq('role', 'user')
          .gte('created_at', monthStart.toISOString())
          .lte('created_at', monthEnd.toISOString())

        // Get leads created in this month
        const { data: leads } = await supabase
          .from('leads')
          .select('id')
          .gte('created_at', monthStart.toISOString())
          .lte('created_at', monthEnd.toISOString())

        analyticsData.push({
          month,
          organizations: orgs?.length || 0,
          subAdmins: subAdmins?.length || 0,
          users: users?.length || 0,
          leads: leads?.length || 0
        })
      }

      return analyticsData
    } catch (error) {
      console.error('Error fetching system analytics:', error)
      return undefined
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
        const orgName = (lead.organizations as any)?.name || 'Unknown Organization'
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
          icon: '📊',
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
    const now = new Date()
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60))
    
    if (diffInHours < 1) {
      return 'Just now'
    } else if (diffInHours < 24) {
      return `${diffInHours} hours ago`
    } else {
      const diffInDays = Math.floor(diffInHours / 24)
      return `${diffInDays} day${diffInDays > 1 ? 's' : ''} ago`
    }
  }
}

/**
 * Hook to use dashboard service
 */
export function useDashboardService(user: CrmUserProfile | null) {
  return new DashboardService(user)
}

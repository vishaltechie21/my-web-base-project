import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { Database } from '../../supabase/types/database.types'
import { UserService } from './userService'

type LeadRow = Database['public']['Tables']['leads']['Row']

export interface LeadAssignmentData {
  leadId: string
  assignedTo: string
  assignedBy: string
}

export interface UserCreationData {
  name: string
  email: string
  role: 'agent'
  phone?: string
  parentId: string
  organizationId: string
}

export interface TeamPerformanceMetrics {
  totalLeads: number
  qualifiedLeads: number
  conversionRate: number
  teamSize: number
  averageResponseTime: number
  topPerformer: string
}

export interface ManagerTeamMember extends CrmUserProfile {
  performance: AgentPerformanceMetrics
}

export interface AgentPerformanceMetrics {
  totalLeads: number
  activeLeads: number
  convertedLeads: number
  conversionRate: string
  averageResponseTime?: number
  lastActivityDate?: string
  qualifiedLeads?: number
  recentActivity?: number
}

export class ManagerService {
  private user: CrmUserProfile | null

  constructor(user: CrmUserProfile | null) {
    this.user = user
  }

  /**
   * Get leads assigned by organization to manager's team
   */
  async getAssignedLeads(): Promise<(LeadRow & { assigned_user?: { name: string; email: string } | null })[]> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    // Get all agents under this manager
    const { data: agents, error: agentsError } = await supabase
      .from('users')
      .select('id')
      .eq('parent_id', this.user.id)
      .eq('role', 'agent')

    if (agentsError || !agents) {
      return []
    }

    const agentIds = agents.map(agent => agent.id)

    if (agentIds.length === 0) {
      return []
    }

    // Get leads assigned to these agents
    const { data: leads, error: leadsError } = await supabase
      .from('leads')
      .select(`
        *,
        assigned_user:users!assigned_to(name, email)
      `)
      .in('assigned_to', agentIds)
      .order('created_at', { ascending: false })
      .limit(20)

    if (leadsError) {
      console.error('Error fetching assigned leads:', leadsError)
      return []
    }

    return leads || []
  }

  /**
   * Get unassigned leads that can be assigned to team members
   */
  async getUnassignedLeads(): Promise<LeadRow[]> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    // Get organization ID for this manager
    const { data: managerData, error: managerError } = await supabase
      .from('users')
      .select('organization_id')
      .eq('id', this.user.id)
      .single()

    if (managerError || !managerData) {
      return []
    }

    // Get unassigned leads in the organization
    const { data: leads, error: leadsError } = await supabase
      .from('leads')
      .select('*')
      .eq('organization_id', managerData.organization_id || '')
      .is('assigned_to', null)
      .order('created_at', { ascending: false })
      .limit(20)

    if (leadsError) {
      console.error('Error fetching unassigned leads:', leadsError)
      return []
    }

    return leads || []
  }

  /**
   * Assign a lead to a team member
   */
  async assignLeadToAgent(leadId: string, agentId: string): Promise<boolean> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    // Check if lead is a closed deal
    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .select('is_deal, deal_stage')
      .eq('id', leadId)
      .single()

    if (leadError) {
      throw new Error('Lead not found')
    }

    // Prevent assignment of closed deals
    if (lead?.is_deal && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')) {
      throw new Error('Cannot assign closed deals (Closed Won or Closed Lost)')
    }

    // Verify the agent is under this manager
    const { data: agent, error: agentError } = await supabase
      .from('users')
      .select('id')
      .eq('id', agentId)
      .eq('parent_id', this.user.id)
      .eq('role', 'agent')
      .single()

    if (agentError || !agent) {
      throw new Error('Agent not found or not under your management')
    }

    // Update the lead assignment
    const { error: updateError } = await supabase
      .from('leads')
      .update({ assigned_to: agentId })
      .eq('id', leadId)

    if (updateError) {
      console.error('Error assigning lead:', updateError)
      return false
    }

    // Create notification for the agent
    await this.createNotification({
      userId: agentId,
      title: 'New Lead Assigned',
      body: `You have been assigned a new lead`,
      type: 'lead_assigned',
      priority: 'normal',
      leadId: leadId,
      metadata: { assignedBy: this.user.id }
    })

    return true
  }

  /**
   * Get team members (agents) under this manager with detailed performance data
   */
  async getTeamMembers(): Promise<ManagerTeamMember[]> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    const { data: agents, error } = await supabase
      .from('users')
      .select(`
        *,
        leads_count:leads(count)
      `)
      .eq('parent_id', this.user.id)
      .eq('role', 'agent')
      .order('name')

    if (error) {
      console.error('Error fetching team members:', error)
      return []
    }

    // Get detailed performance data for each agent
    const agentsWithPerformance = await Promise.all(
      (agents || []).map(async (agent) => {
        const performance = await this.getAgentPerformance(agent.id)
        return {
          ...agent,
          performance
        } as ManagerTeamMember
      })
    )

    return agentsWithPerformance
  }

  /**
   * Get detailed performance metrics for a specific agent
   */
  async getAgentPerformance(agentId: string): Promise<AgentPerformanceMetrics> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    // Verify the agent is under this manager
    const { data: agent, error: agentError } = await supabase
      .from('users')
      .select('id')
      .eq('id', agentId)
      .eq('parent_id', this.user.id)
      .eq('role', 'agent')
      .single()

    if (agentError || !agent) {
      throw new Error('Agent not found or not under your management')
    }

    // Get leads assigned to this agent
    const { data: leads, error: leadsError } = await supabase
      .from('leads')
      .select('id, status, created_at')
      .eq('assigned_to', agentId)

    if (leadsError) {
      console.error('Error fetching agent leads:', leadsError)
      return {
        totalLeads: 0,
        activeLeads: 0,
        convertedLeads: 0,
        conversionRate: '0',
        qualifiedLeads: 0,
        recentActivity: 0,
        averageResponseTime: 0
      }
    }

    const totalLeads = leads?.length || 0
    const qualifiedLeads = leads?.filter(lead => lead.status === 'Qualified').length || 0
    const conversionRate = totalLeads > 0 ? ((qualifiedLeads / totalLeads) * 100).toFixed(1) : '0'

    // Calculate recent activity (leads worked on in last 7 days)
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    const recentActivity = leads?.filter(lead =>
      new Date(lead.created_at) >= sevenDaysAgo
    ).length || 0

    // Mock average response time (in hours)
    const averageResponseTime = 2.5

    return {
      totalLeads,
      activeLeads: leads?.filter(lead => lead.status !== 'Closed').length || 0,
      convertedLeads: qualifiedLeads,
      conversionRate,
      qualifiedLeads,
      recentActivity,
      averageResponseTime
    }
  }

  /**
   * Block or unblock an agent
   */
  async toggleAgentStatus(agentId: string, isBlocked: boolean): Promise<boolean> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    // Verify the agent is under this manager
    const { data: agent, error: agentError } = await supabase
      .from('users')
      .select('id, name')
      .eq('id', agentId)
      .eq('parent_id', this.user.id)
      .eq('role', 'agent')
      .single()

    if (agentError || !agent) {
      throw new Error('Agent not found or not under your management')
    }

    // Update agent status
    const { error: updateError } = await supabase
      .from('users')
      .update({
        status: (isBlocked ? 'suspended' : 'active') as Database['public']['Enums']['crm_user_status'],
        updated_at: new Date().toISOString()
      })
      .eq('id', agentId)

    if (updateError) {
      console.error('Error updating agent status:', updateError)
      return false
    }

    // Create notification for the agent
    await this.createNotification({
      userId: agentId,
      title: isBlocked ? 'Account Blocked' : 'Account Unblocked',
      body: isBlocked
        ? 'Your account has been blocked by your manager. Please contact support.'
        : 'Your account has been unblocked by your manager.',
      type: 'account_status',
      priority: 'high',
      metadata: {
        action: isBlocked ? 'blocked' : 'unblocked',
        blockedBy: this.user.id
      }
    })

    return true
  }

  /**
   * Update agent details
   */
  async updateAgentDetails(agentId: string, updates: { name?: string; email?: string }): Promise<boolean> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    // Verify the agent is under this manager
    const { data: agent, error: agentError } = await supabase
      .from('users')
      .select('id')
      .eq('id', agentId)
      .eq('parent_id', this.user.id)
      .eq('role', 'agent')
      .single()

    if (agentError || !agent) {
      throw new Error('Agent not found or not under your management')
    }

    // Update agent details
    const { error: updateError } = await supabase
      .from('users')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', agentId)

    if (updateError) {
      console.error('Error updating agent details:', updateError)
      return false
    }

    return true
  }

  /**
   * Create a new agent using backend API (secure password hashing on backend)
   * Creates agent with default 'active' status
   */
  async createAgent(agentData: UserCreationData): Promise<boolean> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    try {
      // Use backend API - password hashing happens on backend
      // Agent will be created with 'active' status by default
      const result = await UserService.createAgent({
        name: agentData.name,
        email: agentData.email,
        password: undefined, // Backend will auto-generate if not provided
        phone: agentData.phone || '',
        managerId: this.user.id,
        organizationId: agentData.organizationId
      })

      if (!result.success || !result.agent) {
        console.error('Error creating agent:', result.error)
        return false
      }

      // Create notification for administrators about new agent
      await this.createNotification({
        userId: null, // Will be sent to all administrators
        title: 'New Agent Created',
        body: `${agentData.name} has been created as a new agent by ${this.user.name}`,
        type: 'user_created',
        priority: 'normal',
        metadata: {
          createdBy: this.user.id,
          agentName: agentData.name,
          agentEmail: agentData.email,
          agentId: result.agent.id
        }
      })

      return true
    } catch (error) {
      console.error('Error creating agent:', error)
      return false
    }
  }

  /**
   * Get team performance metrics
   */
  async getTeamPerformanceMetrics(): Promise<TeamPerformanceMetrics> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    // Get team members
    const teamMembers = await this.getTeamMembers()

    // Get leads for the team
    const assignedLeads = await this.getAssignedLeads()

    // Calculate metrics
    const totalLeads = assignedLeads.length
    const qualifiedLeads = assignedLeads.filter(lead => lead.status === 'Qualified').length
    const conversionRate = totalLeads > 0 ? (qualifiedLeads / totalLeads) * 100 : 0

    // Calculate average response time (mock data for now)
    const averageResponseTime = 2.5 // hours

    // Find top performer (mock data for now)
    const topPerformer = teamMembers.length > 0 ? teamMembers[0].name : 'N/A'

    return {
      totalLeads,
      qualifiedLeads,
      conversionRate,
      teamSize: teamMembers.length,
      averageResponseTime,
      topPerformer
    }
  }

  /**
   * Update lead status/qualification
   */
  async updateLeadStatus(leadId: string, status: string, notes?: string): Promise<boolean> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    const updateData: Partial<{ status: string; notes?: string }> = { status }
    if (notes) {
      updateData.notes = notes
    }

    const { error } = await supabase
      .from('leads')
      .update(updateData)
      .eq('id', leadId)

    if (error) {
      console.error('Error updating lead status:', error)
      return false
    }

    return true
  }

  /**
   * Get leads by priority/status for qualification
   */
  async getLeadsForQualification(): Promise<(LeadRow & { assigned_user?: { name: string; email: string } | null })[]> {
    if (!this.user || this.user.role !== 'manager') {
      throw new Error('Unauthorized: Manager role required')
    }

    const assignedLeads = await this.getAssignedLeads()

    // Sort by priority and status
    return assignedLeads.sort((a, b) => {
      // Priority order: Not Contacted > Attempted to Contact > Contacted > Qualified > Unqualified > Lost Lead
      const priorityOrder = {
        'Not Contacted': 1,
        'Attempted to Contact': 2,
        'Contacted': 3,
        'Qualified': 4,
        'Unqualified': 5,
        'Lost Lead': 6
      }

      const aPriority = priorityOrder[a.status as keyof typeof priorityOrder] || 7
      const bPriority = priorityOrder[b.status as keyof typeof priorityOrder] || 7

      return aPriority - bPriority
    })
  }

  /**
   * Create notification
   */
  private async createNotification(notificationData: {
    userId: string | null
    title: string
    body: string
    type: string
    priority: string
    leadId?: string
    metadata?: Record<string, unknown>
  }): Promise<void> {
    const { error } = await supabase
      .from('notification')
      .insert({
        user_id: notificationData.userId || '00000000-0000-0000-0000-000000000000', // Placeholder for admin notifications
        title: notificationData.title,
        body: notificationData.body,
        type: notificationData.type as Database['public']['Enums']['crm_notification_type'],
        priority: notificationData.priority as Database['public']['Enums']['crm_notification_priority'],
        channels: ['in_app', 'push', 'email'], // Ensure email notifications are sent
        lead_id: notificationData.leadId,
        metadata: (notificationData.metadata || {}) as Database['public']['Tables']['notification']['Insert']['metadata'],
        organization_id: this.user?.id || null
      })

    if (error) {
      console.error('Error creating notification:', error)
    }
  }
}
import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { ProjectAgent } from '../types/project'

interface ProjectAgentWithUserRow {
  id: string
  agent_id: string
  is_active: boolean | null
  users: {
    id: string
    name: string
    email: string
  } | {
    id: string
    name: string
    email: string
  }[] | null
}

interface ProjectAgentDetail {
  id: string
  agent_id: string
  is_active: boolean
  users: {
    id: string
    name: string
    email: string
  } | null
}

interface ProjectAgentWithUserDetails extends ProjectAgentDetail {
  users: {
    id: string
    name: string
    email: string
  }
}

export class ProjectAgentService {
  /**
   * Get all agents assigned to a project
   */
  static async getProjectAgents(projectId: string): Promise<ProjectAgent[]> {
    try {
      const { data, error } = await supabase
        .from('project_agents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching project agents:', error)
        throw new Error(`Failed to fetch project agents: ${error.message}`)
      }

      return (data as ProjectAgent[]) || []
    } catch (error) {
      console.error('Error in getProjectAgents:', error)
      throw error
    }
  }

  /**
   * Get all project IDs assigned to an agent
   */
  static async getAgentProjects(agentId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', agentId)
        .eq('is_active', true)

      if (error) {
        console.error('Error fetching agent projects:', error)
        throw new Error(`Failed to fetch agent projects: ${error.message}`)
      }

      return (data || []).map(item => item.project_id)
    } catch (error) {
      console.error('Error in getAgentProjects:', error)
      throw error
    }
  }

  /**
   * Assign a single agent to a project
   */
  static async assignAgentToProject(
    projectId: string,
    agentId: string
  ): Promise<ProjectAgent> {
    try {
      // Check if assignment already exists
      const { data: existing } = await supabase
        .from('project_agents')
        .select('id')
        .eq('project_id', projectId)
        .eq('agent_id', agentId)
        .single()

      if (existing) {
        // Update existing assignment to active
        const { data, error } = await supabase
          .from('project_agents')
          .update({
            is_active: true,
            updated_at: new Date().toISOString()
          })
          .eq('id', existing.id)
          .select()
          .single()

        if (error) {
          throw new Error(`Failed to update agent assignment: ${error.message}`)
        }

        return data as ProjectAgent
      }

      // Create new assignment
      const { data, error } = await supabase
        .from('project_agents')
        .insert({
          project_id: projectId,
          agent_id: agentId,
          is_active: true
        })
        .select()
        .single()

      if (error) {
        console.error('Error assigning agent to project:', error)
        throw new Error(`Failed to assign agent to project: ${error.message}`)
      }

      if (!data) {
        throw new Error('Failed to assign agent to project')
      }

      return data as ProjectAgent
    } catch (error) {
      console.error('Error in assignAgentToProject:', error)
      throw error
    }
  }

  /**
   * Remove agent assignment from project (deactivate)
   */
  static async removeAgentFromProject(
    projectId: string,
    agentId: string
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('project_agents')
        .update({
          is_active: false,
          updated_at: new Date().toISOString()
        })
        .eq('project_id', projectId)
        .eq('agent_id', agentId)

      if (error) {
        console.error('Error removing agent from project:', error)
        throw new Error(`Failed to remove agent assignment: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in removeAgentFromProject:', error)
      throw error
    }
  }

  /**
   * Assign multiple agents to a project (bulk operation)
   * This replaces existing assignments - deactivates old ones and activates new ones
   */
  static async assignAgentsToProject(
    projectId: string,
    agentIds: string[],
    user: CrmUserProfile
  ): Promise<void> {
    try {
      // Only organizations can assign agents
      if (user.role !== 'organization') {
        throw new Error('Only organizations can assign agents to projects')
      }

      // Verify project belongs to organization
      const organizationId = user.role === 'organization' ? user.id : user.organization_id
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      const { data: project } = await supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)
        .eq('organization_id', organizationId)
        .single()

      if (!project) {
        throw new Error('Project not found or access denied')
      }

      // Get existing assignments
      const { data: existingAssignments } = await supabase
        .from('project_agents')
        .select('agent_id')
        .eq('project_id', projectId)

      const existingAgentIds = new Set((existingAssignments || []).map(a => a.agent_id))

      // Deactivate agents not in the new list
      const agentsToDeactivate = Array.from(existingAgentIds).filter(
        id => !agentIds.includes(id)
      )

      if (agentsToDeactivate.length > 0) {
        const { error: deactivateError } = await supabase
          .from('project_agents')
          .update({
            is_active: false,
            updated_at: new Date().toISOString()
          })
          .eq('project_id', projectId)
          .in('agent_id', agentsToDeactivate)

        if (deactivateError) {
          console.error('Error deactivating agents:', deactivateError)
          // Don't throw, continue with activation
        }
      }

      // Activate/create assignments for new agents
      if (agentIds.length > 0) {
        const assignments = agentIds.map(agentId => ({
          project_id: projectId,
          agent_id: agentId,
          is_active: true
        }))

        // Use upsert to handle both insert and update
        const { error: upsertError } = await supabase
          .from('project_agents')
          .upsert(assignments, {
            onConflict: 'project_id,agent_id',
            ignoreDuplicates: false
          })

        if (upsertError) {
          console.error('Error upserting agent assignments:', upsertError)
          throw new Error(`Failed to assign agents: ${upsertError.message}`)
        }

        // Update is_active for existing records
        const { error: updateError } = await supabase
          .from('project_agents')
          .update({
            is_active: true,
            updated_at: new Date().toISOString()
          })
          .eq('project_id', projectId)
          .in('agent_id', agentIds)

        if (updateError) {
          console.error('Error updating agent assignments:', updateError)
          // Don't throw, upsert should have handled it
        }
      }
    } catch (error) {
      console.error('Error in assignAgentsToProject:', error)
      throw error
    }
  }

  /**
   * Check if agent is assigned to project
   */
  static async isAgentAssignedToProject(
    agentId: string,
    projectId: string
  ): Promise<boolean> {
    try {
      const { data, error } = await supabase
        .from('project_agents')
        .select('id')
        .eq('project_id', projectId)
        .eq('agent_id', agentId)
        .eq('is_active', true)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          // No record found
          return false
        }
        console.error('Error checking agent assignment:', error)
        return false
      }

      return !!data
    } catch (error) {
      console.error('Error in isAgentAssignedToProject:', error)
      return false
    }
  }

  /**
   * Get all agents assigned to a project with user details
   * Returns agents with their user information (name, email)
   */
  static async getProjectAgentsWithDetails(projectId: string): Promise<Array<{
    id: string
    agent_id: string
    is_active: boolean
    users: {
      id: string
      name: string
      email: string
    }
  }>> {
    try {
      const { data, error } = await supabase
        .from('project_agents')
        .select(`
          id,
          agent_id,
          is_active,
          users!project_agents_agent_id_fkey(id, name, email)
        `)
        .eq('project_id', projectId)
        .eq('is_active', true)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching project agents with details:', error)
        throw new Error(`Failed to fetch project agents: ${error.message}`)
      }

      // Map the data to handle Supabase's array return for foreign key relationships
      return (data || []).map((item: ProjectAgentWithUserRow): ProjectAgentDetail => ({
        id: item.id,
        agent_id: item.agent_id,
        is_active: !!item.is_active,
        users: Array.isArray(item.users) ? item.users[0] : item.users
      })).filter((item: ProjectAgentDetail): item is ProjectAgentWithUserDetails => item.users != null) as ProjectAgentWithUserDetails[]
    } catch (error) {
      console.error('Error in getProjectAgentsWithDetails:', error)
      throw error
    }
  }

  /**
   * Sync agents from assignment rule to project_agents table
   * This is called when a rule with project_id is saved
   */
  static async syncAgentsFromRule(ruleId: string): Promise<void> {
    try {
      // Get rule with project_id
      const { data: rule, error: ruleError } = await supabase
        .from('assignment_rules')
        .select('project_id')
        .eq('id', ruleId)
        .single()

      if (ruleError) {
        console.error('Error fetching rule:', ruleError)
        throw new Error(`Failed to fetch rule: ${ruleError.message}`)
      }

      if (!rule || !rule.project_id) {
        // Rule has no project_id, nothing to sync
        return
      }

      // Get agents from rule
      const { data: ruleAgents, error: agentsError } = await supabase
        .from('assignment_rule_agents')
        .select('agent_id')
        .eq('rule_id', ruleId)
        .eq('is_active', true)

      if (agentsError) {
        console.error('Error fetching rule agents:', agentsError)
        throw new Error(`Failed to fetch rule agents: ${agentsError.message}`)
      }

      const agentIds = (ruleAgents || []).map(ra => ra.agent_id)

      // Assign all agents from rule to project
      if (agentIds.length > 0) {
        for (const agentId of agentIds) {
          try {
            await this.assignAgentToProject(rule.project_id, agentId)
          } catch (error) {
            console.error(`Error assigning agent ${agentId} to project:`, error)
            // Continue with other agents
          }
        }
      }
    } catch (error) {
      console.error('Error in syncAgentsFromRule:', error)
      throw error
    }
  }

  /**
   * Check if an agent is assigned via assignment rules or to any project
   * Returns true if the agent cannot be removed/unchecked
   */
  static async isAgentProtected(agentId: string): Promise<{
    isProtected: boolean
    reason: 'rule' | 'project' | null
    details?: {
      ruleIds?: string[]
      projectIds?: string[]
    }
  }> {
    try {
      // Check if agent is assigned to any assignment rule
      const { data: ruleAssignments, error: ruleError } = await supabase
        .from('assignment_rule_agents')
        .select('rule_id')
        .eq('agent_id', agentId)
        .eq('is_active', true)

      if (ruleError) {
        console.error('Error checking rule assignments:', ruleError)
        // Continue to check projects even if this fails
      }

      // Check if agent is assigned to any project
      const { data: projectAssignments, error: projectError } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', agentId)
        .eq('is_active', true)

      if (projectError) {
        console.error('Error checking project assignments:', projectError)
        // Continue with rule check results
      }

      const hasRuleAssignments = !!(ruleAssignments && ruleAssignments.length > 0)
      const hasProjectAssignments = !!(projectAssignments && projectAssignments.length > 0)
      const isProtected = hasRuleAssignments || hasProjectAssignments

      return {
        isProtected,
        reason: hasRuleAssignments ? 'rule' : hasProjectAssignments ? 'project' : null,
        details: {
          ruleIds: ruleAssignments?.map(r => r.rule_id) || [],
          projectIds: projectAssignments?.map(p => p.project_id) || []
        }
      }
    } catch (error) {
      console.error('Error in isAgentProtected:', error)
      // Return false on error to allow removal (fail-safe)
      return {
        isProtected: false,
        reason: null
      }
    }
  }
}


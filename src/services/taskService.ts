import { supabase } from '../../supabase/lib/supabase'
import type {
  CreateTaskData,
  TaskWithDetails,
  TaskStatus,
  TaskType,
  TaskMetadata,
  CreateTimelineEventData
} from '../types/timeline'
import type { Json } from '../../supabase/types/database.types'

export class TaskService {
  static async createTask(taskData: CreateTaskData): Promise<string> {
    try {
      // Prepare task metadata
      const taskMetadata: TaskMetadata = {
        task_type: taskData.task_type,
        task_status: 'open',
        task_priority: taskData.task_priority,
        task_subject: taskData.task_subject,
        meeting_date: taskData.meeting_date,
        meeting_time: taskData.meeting_time,
        due_date: taskData.due_date,
        due_time: taskData.due_time,
        assigned_to: taskData.assigned_to
      }

      // Create timeline event data
      const timelineEventData: CreateTimelineEventData = {
        lead_id: taskData.lead_id,
        event_type: 'task',
        event_subtype: 'task_created',
        title: `${taskData.task_type.charAt(0).toUpperCase() + taskData.task_type.slice(1)} Task: ${taskData.task_subject}`,
        description: taskData.description,
        metadata: taskMetadata as unknown as Json,
        priority: taskData.task_priority,
        is_private: false,
        agent_id: taskData.agent_id,
        organization_id: taskData.organization_id
      }

      // Insert into timeline_events table
      const { data, error } = await supabase
        .from('timeline_events')
        .insert(timelineEventData)
        .select('id')
        .single()

      if (error) {
        console.error('Error creating task:', error)
        throw new Error(`Failed to create task: ${error.message}`)
      }

      return data.id
    } catch (error) {
      console.error('Error in createTask:', error)
      throw error
    }
  }

  /**
   * Get tasks for a specific lead filtered by status
   */
  static async getTasksForLead(
    leadId: string,
    status?: TaskStatus,
    taskType?: TaskType
  ): Promise<TaskWithDetails[]> {
    try {
      const query = supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey(id, name, role),
          lead:leads(full_name)
        `)
        .eq('lead_id', leadId)
        .eq('event_type', 'task')
        .in('event_subtype', ['task_created', 'task_updated']) // Only get original tasks, not completion events
        .order('created_at', { ascending: false })

      const { data, error } = await query

      if (error) {
        console.error('Error fetching tasks for lead:', error)
        throw new Error(`Failed to fetch tasks: ${error.message}`)
      }

      // Filter and transform the data
      let filteredTasks = data || []

      // Filter by task status if specified
      if (status) {
        filteredTasks = filteredTasks.filter(task =>
          task.metadata?.task_status === status
        )
      }

      // Filter by task type if specified
      if (taskType) {
        filteredTasks = filteredTasks.filter(task =>
          task.metadata?.task_type === taskType
        )
      }

      // Transform to TaskWithDetails
      return filteredTasks.map(task => ({
        ...task,
        task_metadata: task.metadata as TaskMetadata,
        creator_name: task.agent?.name || 'Unknown',
        creator_role: task.agent?.role || 'unknown',
        lead_name: task.lead?.full_name
      }))
    } catch (error) {
      console.error('Error in getTasksForLead:', error)
      throw error
    }
  }

  /**
   * Get all tasks for organization/manager/agent based on role
   */
  static async getTasksForUser(
    userId: string,
    userRole: string,
    organizationId?: string,
    status?: TaskStatus,
    taskType?: TaskType
  ): Promise<TaskWithDetails[]> {
    try {
      let query = supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey(id, name, role),
          lead:leads(full_name)
        `)
        .eq('event_type', 'task')
        .in('event_subtype', ['task_created', 'task_updated']) // Only get original tasks, not completion events
        .order('created_at', { ascending: false })

      // Apply role-based filtering
      switch (userRole) {
        case 'organization':
          if (organizationId) {
            query = query.eq('organization_id', organizationId)
          }
          break
        case 'manager': {
          // Get tasks created by agents under this manager
          const { data: teamMembers } = await supabase
            .from('users')
            .select('id')
            .eq('parent_id', userId)
            .eq('role', 'agent')

          const agentIds = teamMembers?.map(agent => agent.id) || []
          if (agentIds.length > 0) {
            query = query.in('agent_id', agentIds)
          } else {
            // No agents under this manager
            return []
          }
          break
        }
        case 'agent':
          query = query.eq('agent_id', userId)
          break
        default:
          return []
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching tasks for user:', error)
        throw new Error(`Failed to fetch tasks: ${error.message}`)
      }

      // Filter and transform the data
      let filteredTasks = data || []

      // Filter by task status if specified
      if (status) {
        filteredTasks = filteredTasks.filter(task =>
          task.metadata?.task_status === status
        )
      }

      // Filter by task type if specified
      if (taskType) {
        filteredTasks = filteredTasks.filter(task =>
          task.metadata?.task_type === taskType
        )
      }

      // Transform to TaskWithDetails
      return filteredTasks.map(task => ({
        ...task,
        task_metadata: task.metadata as TaskMetadata,
        creator_name: task.agent?.name || 'Unknown',
        creator_role: task.agent?.role || 'unknown',
        lead_name: task.lead?.full_name
      }))
    } catch (error) {
      console.error('Error in getTasksForUser:', error)
      throw error
    }
  }

  /**
   * Update task status and metadata
   */
  static async updateTask(
    taskId: string,
    updates: Partial<TaskMetadata>,
    description?: string,
    currentUserId?: string
  ): Promise<boolean> {
    try {
      // Check permissions if currentUserId is provided
      if (currentUserId) {
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('role')
          .eq('id', currentUserId)
          .single()

        if (userError || !userData) {
          throw new Error('Failed to verify user permissions')
        }

        // Check if user is organization - organizations cannot update/close tasks
        if (userData.role === 'organization') {
          throw new Error('Organization users do not have permission to update or close tasks')
        }
      }

      // Get current task data
      const { data: currentTask, error: fetchError } = await supabase
        .from('timeline_events')
        .select('metadata, description')
        .eq('id', taskId)
        .single()

      if (fetchError) {
        console.error('Error fetching current task:', fetchError)
        throw new Error(`Failed to fetch task: ${fetchError.message}`)
      }

      // Merge updates with existing metadata
      const updatedMetadata = {
        ...currentTask.metadata,
        ...updates
      }

      // If status is being changed to closed, add completed_at timestamp
      if (updates.task_status === 'closed' && currentTask.metadata?.task_status !== 'closed') {
        updatedMetadata.completed_at = new Date().toISOString()
      }

      // Prepare update data
      const updateData: Partial<{
        metadata: TaskMetadata
        updated_at: string
        description?: string
      }> = {
        metadata: updatedMetadata,
        updated_at: new Date().toISOString()
      }

      if (description !== undefined) {
        updateData.description = description
      }

      // Update the timeline event
      const { error: updateError } = await supabase
        .from('timeline_events')
        .update(updateData)
        .eq('id', taskId)

      if (updateError) {
        console.error('Error updating task:', updateError)
        throw new Error(`Failed to update task: ${updateError.message}`)
      }

      // Note: We don't create a separate completion event to avoid double counting
      // The original task with updated status serves as the completion record

      return true
    } catch (error) {
      console.error('Error in updateTask:', error)
      throw error
    }
  }

  // Removed createTaskCompletionEvent to prevent double counting
  // The original task with updated metadata serves as the complete record

  /**
   * Get task counts for a lead (for badge display)
   */
  static async getTaskCounts(leadId: string): Promise<{ open: number; closed: number }> {
    try {
      const { data, error } = await supabase
        .from('timeline_events')
        .select('metadata, event_subtype')
        .eq('lead_id', leadId)
        .eq('event_type', 'task')
        .in('event_subtype', ['task_created', 'task_updated']) // Only count original tasks, not completion events

      if (error) {
        console.error('Error fetching task counts:', error)
        return { open: 0, closed: 0 }
      }

      const counts = { open: 0, closed: 0 }

      data?.forEach(task => {
        // Skip completion events to avoid double counting
        if (task.event_subtype === 'task_completed') return

        const status = task.metadata?.task_status
        if (status === 'open') counts.open++
        else if (status === 'closed') counts.closed++
      })

      return counts
    } catch (error) {
      console.error('Error in getTaskCounts:', error)
      return { open: 0, closed: 0 }
    }
  }

  /**
   * Delete a task (soft delete by updating metadata)
   */
  static async deleteTask(taskId: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('timeline_events')
        .update({
          metadata: { deleted: true, deleted_at: new Date().toISOString() },
          updated_at: new Date().toISOString()
        })
        .eq('id', taskId)

      if (error) {
        console.error('Error deleting task:', error)
        throw new Error(`Failed to delete task: ${error.message}`)
      }

      return true
    } catch (error) {
      console.error('Error in deleteTask:', error)
      throw error
    }
  }
}
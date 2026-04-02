import { supabase } from '../../supabase/lib/supabase'
import type {
  CreateTaskData,
  TaskWithDetails,
  TaskStatus,
  TaskType,
  TaskMetadata,
  CreateTimelineEventData
} from '../types/timeline'
import type { Database, Json } from '../../supabase/types/database.types'
import type { CrmRole } from '../types/user'

type TaskMetadataPayload = (TaskMetadata & Record<string, unknown>) | null

interface ClosingUserRecord {
  role: CrmRole
  name: string | null
  organization_id: string | null
}

interface TimelineEventWithRoles {
  visible_to_roles?: string[]
}

interface TimelineTaskRow {
  metadata: TaskMetadataPayload
  description: string | null
  lead_id: string
  title: string
  organization_id: string | null
  agent_id: string | null
  created_at: string
}

export class TaskService {
  static async createTask(taskData: CreateTaskData): Promise<string> {
    try {
      // Validate that the lead exists in the database
      if (taskData.lead_id) {
        const { data: leadData, error: leadError } = await supabase
          .from('leads')
          .select('id')
          .eq('id', taskData.lead_id)
          .single()

        if (leadError || !leadData) {
          // If it's a PGRST116 error (not found), provide a clearer error message
          if (leadError?.code === 'PGRST116') {
            throw new Error(`Cannot create task: Lead with ID "${taskData.lead_id}" does not exist. Please ensure the lead is saved before creating a task.`)
          }
          throw new Error(`Failed to validate lead: ${leadError?.message || 'Lead not found'}`)
        }
      }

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
        .insert(timelineEventData as unknown as Database['public']['Tables']['timeline_events']['Insert'])
        .select('id')
        .single()

      if (error) {
        console.error('Error creating task:', error)
        // Provide more specific error messages for common issues
        if (error.code === '23503') {
          // Foreign key constraint violation
          if (error.message.includes('lead_id_fkey')) {
            throw new Error(`Cannot create task: The lead associated with this task does not exist. Please ensure the lead is saved before creating a task.`)
          }
        }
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
          lead:leads(
            full_name,
            assigned_to,
            assigned_user:users!leads_assigned_to_fkey(id, name, role)
          )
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
        filteredTasks = filteredTasks.filter(task => {
          const metadata = task.metadata as unknown as TaskMetadata | null
          return metadata?.task_status === status
        })
      }

      // Filter by task type if specified
      if (taskType) {
        filteredTasks = filteredTasks.filter(task => {
          const metadata = task.metadata as unknown as TaskMetadata | null
          return metadata?.task_type === taskType
        })
      }

      // Transform to TaskWithDetails
      return filteredTasks.map(task => {
        const metadata = task.metadata as unknown as TaskMetadata
        const agent = task.agent as unknown as { id: string; name: string; role: string } | null
        const lead = task.lead as unknown as {
          full_name: string | null
          assigned_to: string | null
          assigned_user: { id: string; name: string; role: CrmRole } | null
        } | null

        return {
          ...task,
          visible_to_roles: (task as TimelineEventWithRoles).visible_to_roles || [],
          task_metadata: metadata,
          creator_name: agent?.name || 'Unknown',
          creator_role: agent?.role || 'unknown',
          lead_name: lead?.full_name || undefined,
          description: task.description ?? undefined,
          created_at: task.created_at || new Date().toISOString(),
          event_date: task.event_date || task.created_at || new Date().toISOString(),
          assigned_agent_id: lead?.assigned_user?.id ?? lead?.assigned_to ?? null,
          assigned_agent_name: lead?.assigned_user?.name ?? null,
          assigned_agent_role: lead?.assigned_user?.role ?? null
        } as unknown as TaskWithDetails
      })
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
          lead:leads(
            full_name,
            assigned_to,
            assigned_user:users!leads_assigned_to_fkey(id, name, role)
          )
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
          // Get tasks created by or assigned to agents under this manager
          const { data: teamMembers } = await supabase
            .from('users')
            .select('id')
            .eq('parent_id', userId)
            .eq('role', 'agent')

          const agentIds = teamMembers?.map(agent => agent.id) || []
          const allTargetIds = [...agentIds, userId]

          // Query for tasks CREATED by team or ASSIGNED to team
          query = query.or(`agent_id.in.(${allTargetIds.join(',')}),metadata->>assigned_to.in.(${allTargetIds.join(',')})`)
          break
        }
        case 'agent':
          // Query for tasks CREATED by or ASSIGNED to this agent
          query = query.or(`agent_id.eq.${userId},metadata->>assigned_to.eq.${userId}`)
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
      let taskList = data || []

      // Filter by task status if specified in the query results
      if (status) {
        taskList = taskList.filter(task =>
          (task.metadata as unknown as TaskMetadata)?.task_status === status
        )
      }

      // Filter by task type if specified
      if (taskType) {
        taskList = taskList.filter(task =>
          (task.metadata as unknown as TaskMetadata)?.task_type === taskType
        )
      }

      // Deduplicate tasks by lead_id + task subject to ensure we count unique tasks
      // and only show the most recent event for each task
      const uniqueTasksMap = new Map<string, TaskWithDetails>()
      taskList.forEach(task => {
        const metadata = task.metadata as unknown as TaskMetadata
        // Use subject + lead_id as unique key, fall back to event ID if no subject
        const taskId = `${task.lead_id}-${metadata?.task_subject || task.id}`
        
        // Since query is ordered by created_at DESC, first one we see is the most recent
        if (!uniqueTasksMap.has(taskId)) {
          uniqueTasksMap.set(taskId, {
            ...task,
            visible_to_roles: (task as TimelineEventWithRoles).visible_to_roles || [],
            task_metadata: metadata,
            creator_name: task.agent?.name || 'Unknown',
            creator_role: task.agent?.role || 'unknown',
            lead_name: task.lead?.full_name,
            assigned_agent_id: task.lead?.assigned_user?.id ?? task.lead?.assigned_to ?? null,
            assigned_agent_name: task.lead?.assigned_user?.name ?? null,
            assigned_agent_role: task.lead?.assigned_user?.role ?? null
          } as unknown as TaskWithDetails)
        }
      })

      return Array.from(uniqueTasksMap.values())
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
      let closingUser: ClosingUserRecord | null = null

      // Check permissions if currentUserId is provided
      if (currentUserId) {
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('role, name, organization_id')
          .eq('id', currentUserId)
          .single<ClosingUserRecord>()

        if (userError || !userData) {
          throw new Error('Failed to verify user permissions')
        }

        // Check if user is organization - organizations cannot update/close tasks
        if (userData.role === 'organization') {
          throw new Error('Organization users do not have permission to update or close tasks')
        }

        closingUser = userData
      }

      // Get current task data
      const { data: currentTask, error: fetchError } = await supabase
        .from('timeline_events')
        .select('metadata, description, lead_id, title, organization_id, agent_id, created_at')
        .eq('id', taskId)
        .single<TimelineTaskRow>()

      if (fetchError) {
        console.error('Error fetching current task:', fetchError)
        throw new Error(`Failed to fetch task: ${fetchError.message}`)
      }

      if (!currentTask.metadata) {
        throw new Error('Task metadata not found for the provided task')
      }

      const existingMetadata = currentTask.metadata as TaskMetadata

      // Merge updates with existing metadata
      const updatedMetadata: TaskMetadata = {
        ...existingMetadata,
        ...updates
      }

      let completionAgentId: string | undefined

      // If status is being changed to closed, capture completion metadata
      const statusChangedToClosed =
        updates.task_status === 'closed' && existingMetadata.task_status !== 'closed'

      if (statusChangedToClosed) {
        const createdAt = currentTask.created_at ? new Date(currentTask.created_at) : null

        if (!createdAt || Number.isNaN(createdAt.getTime())) {
          throw new Error('Unable to determine task creation time. Please try again later.')
        }

        // Check if task has a due date/time
        const dueDate = existingMetadata.due_date && existingMetadata.due_date.trim() ? existingMetadata.due_date.trim() : null
        const dueTime = existingMetadata.due_time && existingMetadata.due_time.trim() ? existingMetadata.due_time.trim() : null

        let canClose = false
        let errorMessage = ''

        if (dueDate) {
          // Task has a due date, check if due time has passed
          try {
            // Combine due_date and due_time (if provided) to create a due datetime
            let dueDateTime: Date

            if (dueTime) {
              // Parse due_time (format: HH:MM)
              const [hours, minutes] = dueTime.split(':').map(Number)
              dueDateTime = new Date(dueDate)
              dueDateTime.setHours(hours, minutes, 0, 0)
            } else {
              // If no due_time, use end of day (23:59:59)
              dueDateTime = new Date(dueDate)
              dueDateTime.setHours(23, 59, 59, 999)
            }

            const now = new Date()

            // If due time has passed, allow closing
            if (now >= dueDateTime) {
              canClose = true
            } else {
              // Due time hasn't passed yet, check 12-hour rule
              const hoursSinceCreation = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60)
              if (hoursSinceCreation >= 12) {
                canClose = true
              } else {
                const dueDateStr = dueDateTime.toLocaleString('en-US', {
                  dateStyle: 'short',
                  timeStyle: 'short'
                })
                errorMessage = `Task cannot be closed yet. The due time (${dueDateStr}) has not passed, and the task must be at least 12 hours old.`
              }
            }
          } catch (error) {
            // If there's an error parsing due date/time, fall back to 12-hour rule
            console.error('Error parsing due date/time:', error)
            const hoursSinceCreation = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60)
            if (hoursSinceCreation >= 12) {
              canClose = true
            } else {
              errorMessage = 'Tasks can only be closed 12 hours after they are created.'
            }
          }
        } else {
          // No due date, apply 12-hour rule
          const hoursSinceCreation = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60)
          if (hoursSinceCreation >= 12) {
            canClose = true
          } else {
            errorMessage = 'Tasks can only be closed 12 hours after they are created.'
          }
        }

        if (!canClose) {
          throw new Error(errorMessage || 'Task cannot be closed at this time.')
        }

        completionAgentId = currentUserId ?? currentTask.agent_id ?? undefined

        if (!completionAgentId) {
          throw new Error('Unable to determine the agent who completed the task')
        }

        updatedMetadata.completed_at = new Date().toISOString()
        updatedMetadata.completed_by = completionAgentId
        updatedMetadata.completed_by_name = closingUser?.name ?? existingMetadata.completed_by_name ?? null
        updatedMetadata.completed_by_role = closingUser?.role ?? existingMetadata.completed_by_role ?? null
      }

      const statusChangedToOpen =
        updates.task_status === 'open' && existingMetadata.task_status === 'closed'

      if (statusChangedToOpen) {
        updatedMetadata.completed_at = undefined
        updatedMetadata.completed_by = undefined
        updatedMetadata.completed_by_name = null
        updatedMetadata.completed_by_role = null
      }

      // Prepare update data
      const updateData: Partial<{
        metadata: Json
        updated_at: string
        description?: string
      }> = {
        metadata: updatedMetadata as unknown as Json,
        updated_at: new Date().toISOString()
      }

      if (description !== undefined) {
        updateData.description = description
      }

      // Update the timeline event
      const { error: updateError } = await supabase
        .from('timeline_events')
        .update(updateData as unknown as Database['public']['Tables']['timeline_events']['Update'])
        .eq('id', taskId)

      if (updateError) {
        console.error('Error updating task:', updateError)
        throw new Error(`Failed to update task: ${updateError.message}`)
      }

      if (statusChangedToClosed) {
        const completionOrganizationId =
          closingUser?.organization_id ?? currentTask.organization_id ?? undefined

        if (!completionOrganizationId) {
          throw new Error('Unable to determine organization to record task completion')
        }

        if (!completionAgentId) {
          throw new Error('Unable to determine the agent who completed the task')
        }

        const baseDescription =
          closingUser?.name?.trim().length
            ? `Task closed by ${closingUser.name}.`
            : currentUserId
              ? 'Task closed by team member.'
              : 'Task marked as completed.'

        const completionDescription =
          description && description.trim().length > 0
            ? `${baseDescription}\n\nUpdate: ${description.trim()}`
            : baseDescription

        const completionMetadata: Record<string, unknown> = {
          ...updatedMetadata,
          original_task_id: taskId,
          completed_by: completionAgentId,
          completed_by_name: closingUser?.name ?? null,
          completed_by_role: closingUser?.role ?? null,
          completion_recorded_at: new Date().toISOString()
        }

        const completionEventData: CreateTimelineEventData = {
          lead_id: currentTask.lead_id,
          event_type: 'task',
          event_subtype: 'task_completed',
          title: `Task Closed: ${existingMetadata.task_subject}`,
          description: completionDescription,
          metadata: completionMetadata as unknown as Json,
          priority: updatedMetadata.task_priority,
          is_private: false,
          agent_id: completionAgentId,
          organization_id: completionOrganizationId
        }

        const { data: completionEvent, error: completionError } = await supabase
          .from('timeline_events')
          .insert(completionEventData as unknown as Database['public']['Tables']['timeline_events']['Insert'])
          .select('id')
          .single()

        if (completionError) {
          console.error('Error recording task completion event:', completionError)
          throw new Error(`Failed to record task completion event: ${completionError.message}`)
        }

        if (completionEvent?.id && typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('timelineEventCreated', {
              detail: { leadId: currentTask.lead_id, eventId: completionEvent.id }
            })
          )
        }
      }

      return true
    } catch (error) {
      console.error('Error in updateTask:', error)
      throw error
    }
  }

  // Completion events are created automatically when a task transitions to closed status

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

        const metadata = task.metadata as unknown as TaskMetadata | null
        const status = metadata?.task_status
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
          metadata: { deleted: true, deleted_at: new Date().toISOString() } as unknown as Json,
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
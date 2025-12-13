import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { HrmsTask, CreateHrmsTaskData, UpdateHrmsTaskData, HrmsTaskStatus } from '../types/hrms'
import EmployeeTimelineService from './employeeTimelineService'

export class HrmsTaskService {
  constructor(private user: CrmUserProfile) { }

  private async getHrManagedEmployeeIds(): Promise<string[]> {
    if (!this.user || this.user.role !== 'hr') {
      return []
    }

    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('hr_manager_id', this.user.id)
      .in('role', ['manager', 'agent', 'other'])

    if (error) {
      console.error('Error fetching HR managed employees:', error)
      return []
    }

    return (data ?? []).map((row) => row.id as string)
  }



  /**
   * Helper to create timeline event safely
   */
  private async createTimelineEventSafe(
    employeeId: string,
    eventType: 'task_assigned' | 'task_completed',
    title: string,
    description: string,
    metadata: any = {},
    priority: 'low' | 'normal' | 'high' | 'urgent' = 'normal'
  ) {
    try {
      const timelineService = new EmployeeTimelineService(this.user)
      await timelineService.createTimelineEvent({
        employee_id: employeeId,
        event_type: eventType,
        title,
        description,
        metadata,
        priority
      })
    } catch (e) {
      console.error(`Failed to create timeline event (${eventType}):`, e)
    }
  }

  /**
   * Create a new HRMS task
   * Admin, organization, HR, and managers can create tasks
   */
  async createTask(data: CreateHrmsTaskData): Promise<HrmsTask> {
    if (!this.user) {
      throw new Error('User profile is required')
    }

    // Check permissions - admin, organization, HR, and managers can create tasks
    if (!['administrator', 'organization', 'hr', 'manager'].includes(this.user.role)) {
      throw new Error('Only administrators, organizations, HR, and managers can create tasks')
    }

    const organizationId = this.user.role === 'administrator' ? null : this.user.organization_id || this.user.id

    if (!organizationId && this.user.role !== 'administrator') {
      throw new Error('Organization ID is required')
    }

    // Verify assigned_to is an employee (agent or manager)
    const { data: assignedUser, error: userError } = await supabase
      .from('users')
      .select('id, role, organization_id, hr_manager_id')
      .eq('id', data.assigned_to)
      .single()

    if (userError || !assignedUser) {
      throw new Error('Assigned employee not found')
    }

    if (!['agent', 'manager', 'other'].includes(assignedUser.role)) {
      throw new Error('Tasks can only be assigned to agents, managers, or other role employees')
    }

    // For non-admin, verify employee belongs to same organization
    if (this.user.role !== 'administrator') {
      if (assignedUser.organization_id !== organizationId) {
        throw new Error('Cannot assign task to employee from different organization')
      }
    }

    if (this.user.role === 'hr') {
      if (assignedUser.hr_manager_id !== this.user.id) {
        throw new Error('You can only assign tasks to employees mapped to you')
      }
    }

    // For managers, verify they can only assign to their team members or themselves
    if (this.user.role === 'manager') {
      // Allow managers to assign tasks to themselves
      if (data.assigned_to === this.user.id) {
        // This is allowed - manager assigning to themselves
      } else {
        // Otherwise, must be a team member
        const { data: teamMember, error: teamError } = await supabase
          .from('users')
          .select('id, reporting_manager_id')
          .eq('id', data.assigned_to)
          .eq('reporting_manager_id', this.user.id)
          .single()

        if (teamError || !teamMember) {
          throw new Error('You can only assign tasks to yourself or your team members')
        }
      }
    }

    const taskData = {
      organization_id: organizationId || assignedUser.organization_id,
      title: data.title,
      description: data.description || null,
      assigned_to: data.assigned_to,
      assigned_by: this.user.id,
      priority: data.priority || 'normal',
      due_date: data.due_date,
      update_reminder_hours: data.update_reminder_hours || 24,
      notes: data.notes || null,
      status: 'pending' as HrmsTaskStatus
    }

    const { data: task, error } = await supabase
      .from('hrms_tasks')
      .insert(taskData)
      .select(`
        *,
        assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
        assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role)
      `)
      .single()

    if (error) {
      console.error('Error creating HRMS task:', error)
      throw new Error(`Failed to create task: ${error.message}`)
    }

    // Log timeline event
    await this.createTimelineEventSafe(
      task.assigned_to,
      'task_assigned',
      'Task Assigned',
      `Task "${task.title}" assigned by ${task.assigned_by_user?.name || 'Manager'}. Due: ${new Date(task.due_date).toLocaleDateString()}`,
      { task_id: task.id },
      task.priority
    )

    return task as HrmsTask
  }

  /**
   * Update a task
   * Assigned employee can update their own tasks
   * Admin/organization/hr can update any task
   */
  async updateTask(taskId: string, data: UpdateHrmsTaskData): Promise<HrmsTask> {
    if (!this.user) {
      throw new Error('User profile is required')
    }

    // Get task to check permissions
    const { data: task, error: taskError } = await supabase
      .from('hrms_tasks')
      .select('*')
      .eq('id', taskId)
      .single()

    if (taskError || !task) {
      throw new Error('Task not found')
    }

    // Check permissions
    let canUpdate =
      ['administrator', 'organization', 'hr'].includes(this.user.role) ||
      (this.user.role === 'agent' || this.user.role === 'manager' || this.user.role === 'other') && task.assigned_to === this.user.id

    if (this.user.role === 'hr' && canUpdate) {
      const managedIds = await this.getHrManagedEmployeeIds()
      canUpdate = managedIds.includes(task.assigned_to)
    }

    // Managers can update tasks assigned to their team members
    if (this.user.role === 'manager' && !canUpdate) {
      const { data: teamMember, error: teamError } = await supabase
        .from('users')
        .select('id, reporting_manager_id')
        .eq('id', task.assigned_to)
        .eq('reporting_manager_id', this.user.id)
        .single()

      if (!teamError && teamMember) {
        canUpdate = true
      }
    }

    if (!canUpdate) {
      throw new Error('You do not have permission to update this task')
    }

    // Agents, managers, and other role users must provide a note when changing status
    if (
      (this.user.role === 'agent' || this.user.role === 'manager' || this.user.role === 'other') &&
      data.status &&
      (!data.status_update_note || data.status_update_note.trim().length === 0)
    ) {
      throw new Error('A status update note is required.')
    }

    // If employee is updating, update timestamps
    const updateData: Record<string, unknown> = { ...data }

    if (typeof data.status_update_note === 'string') {
      updateData.status_update_note = data.status_update_note.trim()
    }
    if (this.user.role === 'agent' || this.user.role === 'manager' || this.user.role === 'other') {
      updateData.last_updated_at = new Date().toISOString()
      updateData.last_updated_by = this.user.id
    }

    // If status is being changed to completed, set completed_at
    if (data.status === 'completed' && task.status !== 'completed') {
      updateData.completed_at = new Date().toISOString()
      updateData.completed_by = this.user.id
    }

    // If status is being changed from completed, clear completed_at
    if (data.status && data.status !== 'completed' && task.status === 'completed') {
      updateData.completed_at = null
      updateData.completed_by = null
    }

    const { data: updatedTask, error } = await supabase
      .from('hrms_tasks')
      .update(updateData)
      .eq('id', taskId)
      .select(`
        *,
        assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
        assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role),
        completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role),
        last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role)
      `)
      .single()

    if (error) {
      console.error('Error updating HRMS task:', error)
      throw new Error(`Failed to update task: ${error.message}`)
    }

    // Log completion timeline event
    if (updatedTask.status === 'completed' && task.status !== 'completed') {
      await this.createTimelineEventSafe(
        updatedTask.assigned_to,
        'task_completed',
        'Task Completed',
        `Task "${updatedTask.title}" has been completed by ${updatedTask.completed_by_user?.name || 'User'}.`,
        { task_id: updatedTask.id },
        updatedTask.priority
      )
    }

    return updatedTask as HrmsTask
  }

  /**
   * Get tasks for a user based on their role
   */
  async getTasks(
    filters?: {
      assignedTo?: string
      assignedBy?: string
      status?: HrmsTaskStatus
      priority?: string
      organizationId?: string
    }
  ): Promise<HrmsTask[]> {
    if (!this.user) {
      throw new Error('User profile is required')
    }

    let query = supabase
      .from('hrms_tasks')
      .select(`
        *,
        assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
        assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role),
        completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role),
        last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role)
      `)
      .order('created_at', { ascending: false })

    // Apply role-based filtering
    if (this.user.role === 'administrator') {
      // Administrators can see all tasks (like organization role)
      // If organizationId filter is provided, filter by it; otherwise show all
      if (filters?.organizationId) {
        query = query.eq('organization_id', filters.organizationId)
      }
      // If no organizationId filter, show all tasks (no additional filter needed)
    } else if (this.user.role === 'organization') {
      const organizationId = this.user.organization_id || this.user.id
      query = query.eq('organization_id', organizationId)
    } else if (this.user.role === 'hr') {
      const managedIds = await this.getHrManagedEmployeeIds()
      if (managedIds.length === 0) {
        return []
      }
      query = query.in('assigned_to', managedIds)
    } else if (this.user.role === 'manager') {
      // Managers can see:
      // 1. Tasks assigned TO them (by organization/HR)
      // 2. Tasks assigned to their team members
      // 3. Tasks they created (assigned_by = manager.id)
      try {
        const { data: teamMembers, error: teamError } = await supabase
          .from('users')
          .select('id')
          .or(`reporting_manager_id.eq.${this.user.id},parent_id.eq.${this.user.id}`)
          .eq('role', 'agent')

        if (teamError) {
          console.error('Error fetching manager team members:', teamError)
          // Continue even if team fetch fails - manager can still see their own tasks
        }

        const teamMemberIds = (teamMembers || []).map((m) => m.id as string)
        const allAssignedToIds = [this.user.id, ...teamMemberIds]

        // Fetch tasks in two queries and combine to avoid OR syntax issues
        const [assignedTasksResult, createdTasksResult] = await Promise.all([
          // Tasks assigned to manager or team members
          allAssignedToIds.length > 0
            ? supabase
              .from('hrms_tasks')
              .select('id')
              .in('assigned_to', allAssignedToIds)
            : { data: [], error: null },
          // Tasks created by manager
          supabase
            .from('hrms_tasks')
            .select('id')
            .eq('assigned_by', this.user.id)
        ])

        // Check for errors in task fetching
        if (assignedTasksResult.error) {
          console.error('Error fetching assigned tasks:', assignedTasksResult.error)
        }
        if (createdTasksResult.error) {
          console.error('Error fetching created tasks:', createdTasksResult.error)
        }

        // Combine unique task IDs
        const taskIds = new Set<string>()
        if (assignedTasksResult.data) {
          assignedTasksResult.data.forEach((t: { id: string }) => taskIds.add(t.id))
        }
        if (createdTasksResult.data) {
          createdTasksResult.data.forEach((t: { id: string }) => taskIds.add(t.id))
        }

        // If no tasks found, return empty array
        if (taskIds.size === 0) {
          return []
        }

        // Create a new query for fetching full task data with the combined IDs
        const { data: tasksData, error: tasksError } = await supabase
          .from('hrms_tasks')
          .select(`
            *,
            assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
            assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role),
            completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role),
            last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role)
          `)
          .in('id', Array.from(taskIds))
          .order('created_at', { ascending: false })

        if (tasksError) {
          console.error('Error fetching HRMS tasks:', tasksError)
          throw new Error(`Failed to fetch tasks: ${tasksError.message}`)
        }

        return (tasksData || []) as HrmsTask[]
      } catch (error) {
        console.error('Error in manager task fetching:', error)
        // Return empty array on error instead of throwing, so page doesn't break
        return []
      }
    } else if (this.user.role === 'agent' || this.user.role === 'other') {
      // Agents and other role users can only see tasks assigned to them
      query = query.eq('assigned_to', this.user.id)
    }

    // Apply additional filters
    if (filters?.assignedTo) {
      query = query.eq('assigned_to', filters.assignedTo)
    }

    if (filters?.assignedBy) {
      query = query.eq('assigned_by', filters.assignedBy)
    }

    if (filters?.status) {
      query = query.eq('status', filters.status)
    }

    if (filters?.priority) {
      query = query.eq('priority', filters.priority)
    }

    const { data, error } = await query

    if (error) {
      console.error('Error fetching HRMS tasks:', error)
      throw new Error(`Failed to fetch tasks: ${error.message}`)
    }

    const tasks = (data || []) as HrmsTask[]

    // Automatically check and mark overdue tasks (client-side logic)
    // This ensures tasks are marked as overdue when fetched
    const now = new Date()
    const overdueTaskIds: string[] = []

    for (const task of tasks) {
      if (task.status === 'completed' || task.status === 'cancelled' || task.status === 'overdue') {
        continue
      }

      const dueDate = new Date(task.due_date)
      if (dueDate < now && !task.completed_at) {
        overdueTaskIds.push(task.id)
      }
    }

    // Update overdue tasks in batch if any found
    if (overdueTaskIds.length > 0 && ['administrator', 'organization', 'hr'].includes(this.user.role)) {
      // Only admin/organization/hr can update status, but we check overdue for all users
      try {
        await supabase
          .from('hrms_tasks')
          .update({ status: 'overdue', updated_at: now.toISOString() })
          .in('id', overdueTaskIds)

        // Update local task status
        for (const task of tasks) {
          if (overdueTaskIds.includes(task.id)) {
            task.status = 'overdue'
          }
        }
      } catch (updateError) {
        // Log but don't fail the request if marking overdue fails
        console.error('Error marking overdue tasks during fetch:', updateError)
      }
    }

    return tasks
  }

  /**
   * Get a single task by ID
   */
  async getTaskById(taskId: string): Promise<HrmsTask> {
    if (!this.user) {
      throw new Error('User profile is required')
    }

    const { data: task, error } = await supabase
      .from('hrms_tasks')
      .select(`
        *,
        assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
        assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role),
        completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role),
        last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role)
      `)
      .eq('id', taskId)
      .single()

    if (error || !task) {
      throw new Error('Task not found')
    }

    // Check permissions
    let canView =
      ['administrator', 'organization', 'hr'].includes(this.user.role) ||
      (this.user.role === 'agent' || this.user.role === 'manager' || this.user.role === 'other') && task.assigned_to === this.user.id

    if (this.user.role === 'hr' && canView) {
      const managedIds = await this.getHrManagedEmployeeIds()
      canView = managedIds.includes(task.assigned_to)
    }

    if (!canView) {
      throw new Error('You do not have permission to view this task')
    }

    return task as HrmsTask
  }

  /**
   * Delete a task (only admin/organization/hr)
   */
  async deleteTask(taskId: string): Promise<void> {
    if (!this.user) {
      throw new Error('User profile is required')
    }

    // Get task to check permissions
    const { data: task, error: taskError } = await supabase
      .from('hrms_tasks')
      .select('assigned_to')
      .eq('id', taskId)
      .single()

    if (taskError || !task) {
      throw new Error('Task not found')
    }

    // Check permissions
    let canDelete = ['administrator', 'organization', 'hr'].includes(this.user.role)

    if (this.user.role === 'hr') {
      const managedIds = await this.getHrManagedEmployeeIds()
      if (!managedIds.includes(task.assigned_to)) {
        throw new Error('You can only delete tasks for your assigned employees')
      }
    }

    // Managers can delete tasks assigned to their team members
    if (this.user.role === 'manager') {
      const { data: teamMember, error: teamError } = await supabase
        .from('users')
        .select('id, reporting_manager_id')
        .eq('id', task.assigned_to)
        .eq('reporting_manager_id', this.user.id)
        .single()

      if (!teamError && teamMember) {
        canDelete = true
      }
    }

    if (!canDelete) {
      throw new Error('You do not have permission to delete this task')
    }

    const { error } = await supabase
      .from('hrms_tasks')
      .delete()
      .eq('id', taskId)

    if (error) {
      console.error('Error deleting HRMS task:', error)
      throw new Error(`Failed to delete task: ${error.message}`)
    }
  }

  /**
   * Mark tasks as overdue (should be called periodically)
   * Updates tasks that are past their due date and not completed
   */
  async markOverdueTasks(): Promise<void> {
    if (!this.user) {
      throw new Error('User profile is required')
    }

    if (!['administrator', 'organization', 'hr'].includes(this.user.role)) {
      throw new Error('Only administrators, organizations, and HR can mark tasks as overdue')
    }

    const now = new Date().toISOString()

    const query = supabase
      .from('hrms_tasks')
      .update({
        status: 'overdue',
        updated_at: now
      })
      .in('status', ['pending', 'in_progress'])
      .lt('due_date', now)
      .is('completed_at', null)

    if (this.user.role === 'hr') {
      const managedIds = await this.getHrManagedEmployeeIds()
      if (managedIds.length === 0) {
        return
      }
      query.in('assigned_to', managedIds)
    } else if (this.user.role === 'organization') {
      query.eq('organization_id', this.user.organization_id || this.user.id)
    }

    const { error } = await query

    if (error) {
      console.error('Error marking overdue tasks:', error)
      throw new Error(`Failed to mark overdue tasks: ${error.message}`)
    }
  }

  /**
   * Check and update performance impact for tasks
   * Tasks that are overdue or not updated in time will impact performance
   */
  async checkTaskPerformanceImpact(userId: string): Promise<{
    overdueTasks: number
    notUpdatedTasks: number
    totalImpacted: number
  }> {
    if (!this.user) {
      throw new Error('User profile is required')
    }

    // Get all tasks for the user
    const tasks = await this.getTasks({ assignedTo: userId })

    const now = new Date()
    let overdueTasks = 0
    let notUpdatedTasks = 0

    for (const task of tasks) {
      if (task.status === 'completed' || task.status === 'cancelled') {
        continue
      }

      const dueDate = new Date(task.due_date)
      const isOverdue = dueDate < now

      // Check if task is not updated in time
      const lastUpdate = task.last_updated_at ? new Date(task.last_updated_at) : new Date(task.created_at)
      const updateDeadline = new Date(lastUpdate.getTime() + task.update_reminder_hours * 60 * 60 * 1000)
      const isNotUpdated = updateDeadline < now && dueDate > now

      if (isOverdue || isNotUpdated) {
        // Mark task as performance impacted if not already
        if (!task.performance_impacted) {
          await supabase
            .from('hrms_tasks')
            .update({ performance_impacted: true })
            .eq('id', task.id)
        }

        if (isOverdue) {
          overdueTasks++
        }
        if (isNotUpdated) {
          notUpdatedTasks++
        }
      }
    }

    const totalImpacted = overdueTasks + notUpdatedTasks

    return {
      overdueTasks,
      notUpdatedTasks,
      totalImpacted
    }
  }

  /**
   * Get task statistics for dashboard
   */
  async getTaskStatistics(filters?: {
    assignedTo?: string
    organizationId?: string
  }): Promise<{
    total: number
    pending: number
    in_progress: number
    completed: number
    overdue: number
    performance_impacted: number
  }> {
    const tasks = await this.getTasks(filters)

    return {
      total: tasks.length,
      pending: tasks.filter(t => t.status === 'pending').length,
      in_progress: tasks.filter(t => t.status === 'in_progress').length,
      completed: tasks.filter(t => t.status === 'completed').length,
      overdue: tasks.filter(t => t.status === 'overdue').length,
      performance_impacted: tasks.filter(t => t.performance_impacted).length
    }
  }
}


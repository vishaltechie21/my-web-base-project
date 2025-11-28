import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { HrmsTask, CreateHrmsTaskData, UpdateHrmsTaskData, HrmsTaskStatus } from '../types/hrms'

export class HrmsTaskService {
  constructor(private user: CrmUserProfile) {}

  private async getHrManagedEmployeeIds(): Promise<string[]> {
    if (!this.user || this.user.role !== 'hr') {
      return []
    }

    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('hr_manager_id', this.user.id)
      .in('role', ['manager', 'agent'])

    if (error) {
      console.error('Error fetching HR managed employees:', error)
      return []
    }

    return (data ?? []).map((row) => row.id as string)
  }

  /**
   * Create a new HRMS task
   * Only admin, organization, or HR can create tasks
   */
  async createTask(data: CreateHrmsTaskData): Promise<HrmsTask> {
    if (!this.user) {
      throw new Error('User profile is required')
    }

    // Check permissions - only admin, organization, or HR can create tasks
    if (!['administrator', 'organization', 'hr'].includes(this.user.role)) {
      throw new Error('Only administrators, organizations, and HR can create tasks')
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

    if (!['agent', 'manager'].includes(assignedUser.role)) {
      throw new Error('Tasks can only be assigned to agents or managers')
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
      (this.user.role === 'agent' || this.user.role === 'manager') && task.assigned_to === this.user.id

    if (this.user.role === 'hr' && canUpdate) {
      const managedIds = await this.getHrManagedEmployeeIds()
      canUpdate = managedIds.includes(task.assigned_to)
    }

    if (!canUpdate) {
      throw new Error('You do not have permission to update this task')
    }

    // Agents and managers must provide a note when changing status
    if (
      (this.user.role === 'agent' || this.user.role === 'manager') &&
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
    if (this.user.role === 'agent' || this.user.role === 'manager') {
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
      if (filters?.organizationId) {
        query = query.eq('organization_id', filters.organizationId)
      }
    } else if (this.user.role === 'organization') {
      const organizationId = this.user.organization_id || this.user.id
      query = query.eq('organization_id', organizationId)
    } else if (this.user.role === 'hr') {
      const managedIds = await this.getHrManagedEmployeeIds()
      if (managedIds.length === 0) {
        return []
      }
      query = query.in('assigned_to', managedIds)
    } else if (this.user.role === 'agent' || this.user.role === 'manager') {
      // Employees can only see tasks assigned to them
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
      (this.user.role === 'agent' || this.user.role === 'manager') && task.assigned_to === this.user.id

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

    if (!['administrator', 'organization', 'hr'].includes(this.user.role)) {
      throw new Error('Only administrators, organizations, and HR can delete tasks')
    }

    if (this.user.role === 'hr') {
      const { data: task, error } = await supabase
        .from('hrms_tasks')
        .select('assigned_to')
        .eq('id', taskId)
        .single()

      if (error || !task) {
        throw new Error('Task not found')
      }

      const managedIds = await this.getHrManagedEmployeeIds()
      if (!managedIds.includes(task.assigned_to)) {
        throw new Error('You can only delete tasks for your assigned employees')
      }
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


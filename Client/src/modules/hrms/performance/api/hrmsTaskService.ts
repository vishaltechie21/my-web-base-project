import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type { HrmsTask, CreateHrmsTaskData, UpdateHrmsTaskData, HrmsTaskStatus } from '@hrms/types'
import EmployeeTimelineService from '@hrms/employees/api/employeeTimelineService'
import { notifyTaskAssigned } from '@hrms/performance/utils/hrmsNotifications'

export class HrmsTaskService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Helper to create timeline event safely
   */
  private async createTimelineEventSafe(
    employeeId: string,
    eventType: 'task_assigned' | 'task_completed',
    title: string,
    description: string,
    metadata: Record<string, unknown> = {},
    priority: 'low' | 'normal' | 'high' | 'urgent' = 'normal'
  ) {
    try {
      const timelineService = new EmployeeTimelineService(this.user)
      await timelineService.createTimelineEvent({
        employee_id: employeeId,
        event_type: 'assignment',
        title,
        description,
        metadata: { ...metadata, original_type: eventType },
        priority
      })
    } catch (error) {
      console.error('Error creating timeline event for task:', error)
    }
  }

  /**
   * Create a new HRMS task
   */
  async createTask(data: CreateHrmsTaskData): Promise<HrmsTask> {
    if (!data.title || !data.assigned_to || !data.due_date) {
      throw new Error('Title, Assignee, and Due Date are required')
    }
    try {
      // Prioritize organization_id from data (useful for Administrators)
      // Otherwise fallback to user's organization_id or their own ID
      const organizationId = data.organization_id || (this.user.role === 'administrator' ? null : this.user.organization_id || this.user.id)

      const response = await fetch(`${API_BASE_URL}/api/hrms-tasks`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          ...data,
          organization_id: organizationId,
          assigned_by: this.user.id,
          status: 'pending'
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create task')
      }

      const result = await response.json()
      const task = result.data as HrmsTask

      // Log timeline event
      await this.createTimelineEventSafe(
        task.assigned_to,
        'task_assigned',
        'Task Assigned',
        `Task "${task.title}" assigned by ${task.assigned_by_user?.name || 'Manager'}. Due: ${new Date(task.due_date).toLocaleDateString()}`,
        { task_id: task.id },
        task.priority
      )
      
      // Send notification to the assigned user
      await notifyTaskAssigned(
        task.assigned_to,
        task.title,
        this.user.name,
        task.id
      )

      return task
    } catch (error) {
      console.error('Error in createTask:', error)
      throw error
    }
  }

  /**
   * Update a task
   */
  async updateTask(taskId: string, data: UpdateHrmsTaskData): Promise<HrmsTask> {
    try {
      // Get existing task for state comparison
      const oldTask = await this.getTaskById(taskId)

      const updateData: UpdateHrmsTaskData & {
        last_updated_at?: string;
        last_updated_by?: string;
        completed_at?: string;
        completed_by?: string;
      } = { ...data }

      if (this.user.role === 'agent' || this.user.role === 'manager' || this.user.role === 'other') {
        updateData.last_updated_at = new Date().toISOString()
        updateData.last_updated_by = this.user.id
      }

      // Handle completion status
      if (data.status === 'completed' && oldTask.status !== 'completed') {
        updateData.completed_at = new Date().toISOString()
        updateData.completed_by = this.user.id
      }

      const response = await fetch(`${API_BASE_URL}/api/hrms-tasks/${taskId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(updateData)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update task')
      }

      const result = await response.json()
      const updatedTask = result.data as HrmsTask

      // Log completion timeline event
      if (updatedTask.status === 'completed' && oldTask.status !== 'completed') {
        await this.createTimelineEventSafe(
          updatedTask.assigned_to,
          'task_completed',
          'Task Completed',
          `Task "${updatedTask.title}" has been completed by ${updatedTask.completed_by_user?.name || 'User'}.`,
          { task_id: updatedTask.id },
          updatedTask.priority
        )
      }

      return updatedTask
    } catch (error) {
      console.error('Error in updateTask:', error)
      throw error
    }
  }

  /**
   * Get tasks for a user based on their role
   */
  async getTasks(
    filters?: {
      assignedTo?: string | string[]
      assignedBy?: string
      status?: HrmsTaskStatus
      priority?: string
      organizationId?: string
      startDate?: string
      endDate?: string
    }
  ): Promise<HrmsTask[]> {
    try {
      const params = new URLSearchParams()
      if (filters?.assignedTo) {
        if (Array.isArray(filters.assignedTo)) {
          filters.assignedTo.forEach(id => params.append('assignedTo', id))
        } else {
          params.append('assignedTo', filters.assignedTo)
        }
      }
      if (filters?.assignedBy) params.append('assignedBy', filters.assignedBy)
      if (filters?.status) params.append('status', filters.status)
      if (filters?.priority) params.append('priority', filters.priority)
      if (filters?.organizationId) params.append('organizationId', filters.organizationId)
      if (filters?.startDate) params.append('startDate', filters.startDate)
      if (filters?.endDate) params.append('endDate', filters.endDate)

      // Role-based filtering handled by backend controller (this matches original logic's goals)
      const response = await fetch(`${API_BASE_URL}/api/hrms-tasks?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch tasks')
      }

      const result = await response.json()
      return (result.data as HrmsTask[]) || []
    } catch (error) {
      console.error('Error in getTasks:', error)
      throw error
    }
  }

  /**
   * Get a single task by ID
   */
  async getTaskById(taskId: string): Promise<HrmsTask> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/hrms-tasks/${taskId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Task not found')
      }

      const result = await response.json()
      return result.data as HrmsTask
    } catch (error) {
      console.error('Error in getTaskById:', error)
      throw error
    }
  }

  /**
   * Delete a task
   */
  async deleteTask(taskId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/hrms-tasks/${taskId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete task')
      }
    } catch (error) {
      console.error('Error in deleteTask:', error)
      throw error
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

  /**
   * Mark tasks as overdue if their deadline has passed
   */
  async markOverdueTasks(): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/hrms-tasks/mark-overdue`, {
        method: 'POST',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to mark overdue tasks')
      }
    } catch (error) {
      console.error('Error marking tasks as overdue:', error)
    }
  }
}

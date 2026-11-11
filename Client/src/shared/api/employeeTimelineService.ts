import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'

export type EmployeeTimelineEventType =
  | 'employee_created'
  | 'employee_joined'
  | 'status_change'
  | 'attendance_checkin'
  | 'attendance_checkout'
  | 'attendance_absent'
  | 'attendance_on_leave'
  | 'leave_request'
  | 'leave_approved'
  | 'leave_rejected'
  | 'leave_cancelled'
  | 'kpi_created'
  | 'kpi_updated'
  | 'kpi_completed'
  | 'appraisal_created'
  | 'appraisal_completed'
  | 'document_uploaded'
  | 'document_expired'
  | 'document_renewed'
  | 'profile_updated'
  | 'onboarding_completed'
  | 'offboarding_initiated'
  | 'offboarding_completed'
  | 'assignment'
  | 'note'
  | 'task_assigned'
  | 'task_completed'

export interface CreateEmployeeTimelineEventData {
  employee_id: string
  event_type: EmployeeTimelineEventType
  event_subtype?: string
  title: string
  description?: string
  notes?: string
  metadata?: Record<string, unknown>
  outcome?: string
  priority?: 'low' | 'normal' | 'high' | 'urgent'
  is_private?: boolean
  duration?: number
  event_date?: string
}

export interface EmployeeTimelineEvent {
  id: string
  employee_id: string
  organization_id: string
  event_type: EmployeeTimelineEventType
  event_subtype: string | null
  title: string
  description: string | null
  notes: string | null
  metadata: Record<string, unknown>
  outcome: string | null
  priority: 'low' | 'normal' | 'high' | 'urgent'
  is_private: boolean
  duration: number | null
  event_date: string
  created_at: string
  created_by: string
}

export interface EmployeeTimelineEventWithCreator extends EmployeeTimelineEvent {
  creator?: {
    id: string
    name: string
    email: string
  } | null
}

class EmployeeTimelineService {
  constructor(private user: CrmUserProfile | null) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Get all timeline events for an employee
   */
  async getEmployeeTimelineEvents(employeeId: string): Promise<EmployeeTimelineEventWithCreator[]> {
    try {
      if (!this.user) throw new Error('User not authenticated')

      const response = await fetch(`${API_BASE_URL}/api/employee-timeline/${employeeId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch timeline events')
      }

      const result = await response.json()
      return (result.data as EmployeeTimelineEventWithCreator[]) || []
    } catch (error) {
      console.error('Error in getEmployeeTimelineEvents:', error)
      throw error
    }
  }

  /**
   * Create a new timeline event
   */
  async createTimelineEvent(eventData: CreateEmployeeTimelineEventData): Promise<string> {
    try {
      if (!this.user) throw new Error('User not authenticated')

      const response = await fetch(`${API_BASE_URL}/api/employee-timeline`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          ...eventData,
          created_by: this.user.id
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create timeline event')
      }

      const result = await response.json()
      return result.id
    } catch (error) {
      console.error('Error in createTimelineEvent:', error)
      throw error
    }
  }
}

export default EmployeeTimelineService

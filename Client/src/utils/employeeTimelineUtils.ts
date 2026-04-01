import EmployeeTimelineService from '../services/employeeTimelineService'
import type { CrmUserProfile } from '../types/user'
import type { Json } from '../../supabase/types/database.types'

export type EmployeeTimelineEventType = 'employee_created' | 'employee_joined' | 'status_change' | 'attendance_checkin' | 'attendance_checkout' | 'attendance_absent' | 'attendance_on_leave' | 'leave_request' | 'leave_approved' | 'leave_rejected' | 'leave_cancelled' | 'kpi_created' | 'kpi_updated' | 'kpi_completed' | 'appraisal_created' | 'appraisal_completed' | 'document_uploaded' | 'document_expired' | 'document_renewed' | 'profile_updated' | 'onboarding_completed' | 'offboarding_initiated' | 'offboarding_completed' | 'assignment' | 'note' | 'task_assigned' | 'task_completed'

export interface CreateEmployeeTimelineEventData {
  employee_id: string
  event_type: EmployeeTimelineEventType
  event_subtype?: string
  title: string
  description?: string
  notes?: string
  metadata?: Record<string, Json>
  outcome?: string
  priority?: 'low' | 'normal' | 'high' | 'urgent'
  is_private?: boolean
  duration?: number
  event_date?: string
}

/**
 * Automatically create an employee timeline event
 */
export async function createEmployeeTimelineEvent(
  user: CrmUserProfile | null,
  data: CreateEmployeeTimelineEventData
): Promise<void> {
  try {
    if (!user) {
      console.error('No user profile found for timeline event')
      return
    }

    const service = new EmployeeTimelineService(user)
    await service.createTimelineEvent(data as any)

    // Dispatch custom event to notify timeline components to refresh
    window.dispatchEvent(
      new CustomEvent('employee-timeline-event-created', {
        detail: { employeeId: data.employee_id }
      })
    )
  } catch (error) {
    console.error('Error creating employee timeline event:', error)
    // Don't throw - timeline event creation should not break the main flow
  }
}


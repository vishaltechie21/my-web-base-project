import EmployeeTimelineService, { 
  type EmployeeTimelineEventType, 
  type CreateEmployeeTimelineEventData 
} from '@hrms/employees/api/employeeTimelineService'
import type { CrmUserProfile } from '@shared/types/user'

// Exported types from EmployeeTimelineService
export type { EmployeeTimelineEventType, CreateEmployeeTimelineEventData }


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
    await service.createTimelineEvent(data)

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


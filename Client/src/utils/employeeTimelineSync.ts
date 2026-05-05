import { createEmployeeTimelineEvent, type EmployeeTimelineEventType } from './employeeTimelineUtils'
import type { CrmUserProfile } from '../types/user'
import type { AttendanceRecord, LeaveRequest, EmployeeKPI, Appraisal, HRMSDocument } from '../types/hrms'
import { formatDate } from './dateFormat'
import { API_BASE_URL, getAuthHeaders } from '../api'

interface SyncTimelineData {
  employee: CrmUserProfile
  employeeData?: {
    created_at?: string
    date_of_joining?: string
  } | null
  attendanceRecords?: AttendanceRecord[]
  leaveRequests?: LeaveRequest[]
  kpis?: EmployeeKPI[]
  appraisals?: Appraisal[]
  documents?: HRMSDocument[]
}

/**
 * Sync existing employee data to timeline events in the database
 * This ensures all historical data is captured in the timeline
 */
export async function syncEmployeeTimelineToDatabase(
  user: CrmUserProfile | null,
  data: SyncTimelineData
): Promise<void> {
  if (!user) {
    console.error('No user profile found for timeline sync')
    return
  }

  try {
    // Use backend API to sync employee timeline data
    const response = await fetch(`${API_BASE_URL}/api/employee-timeline/sync`, {
      method: 'POST',
      headers: {
        ...getAuthHeaders(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        employeeId: data.employee.id,
        syncData: data
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to sync employee timeline');
    }

    console.log('Employee timeline synced successfully');
  } catch (error) {
    console.error('Error syncing employee timeline:', error);
    // Don't throw - timeline sync is supplementary
  }
}

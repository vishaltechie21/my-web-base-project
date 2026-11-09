import { createEmployeeTimelineEvent, type EmployeeTimelineEventType } from '@shared/utils/employeeTimelineUtils'
import type { CrmUserProfile } from '@shared/types/user'
import type { AttendanceRecord, LeaveRequest, EmployeeKPI, Appraisal, HRMSDocument } from '../types/hrms'
import { formatDate } from '@shared/utils/dateFormat'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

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

    // 1. Sync Employee Created event
    if (data.employee.created_at) {
      await createEmployeeTimelineEvent(user, {
        employee_id: data.employee.id,
        event_type: 'employee_created',
        title: 'Employee Created',
        description: `Employee "${data.employee.name}" was added to the system`,
        event_date: data.employee.created_at,
        metadata: {
          email: data.employee.email,
          role: data.employee.role
        }
      })
    }

    // 2. Sync Date of Joining event
    if (data.employeeData?.date_of_joining) {
      await createEmployeeTimelineEvent(user, {
        employee_id: data.employee.id,
        event_type: 'employee_joined',
        title: 'Date of Joining',
        description: `Employee joined on ${formatDate(new Date(data.employeeData.date_of_joining))}`,
        event_date: data.employeeData.date_of_joining,
        metadata: {}
      })
    }

    // 3. Sync Attendance records
    if (data.attendanceRecords) {
      for (const record of data.attendanceRecords) {
        if (record.status === 'present') {
          await createEmployeeTimelineEvent(user, {
            employee_id: data.employee.id,
            event_type: record.check_in_time && !record.check_out_time ? 'attendance_checkin' : 'attendance_checkout',
            title: record.status === 'present' ? 'Attendance - Present' : 'Attendance - Absent',
            description: record.status === 'present'
              ? `${record.check_in_time ? `Checked in at ${new Date(record.check_in_time).toLocaleTimeString()}` : 'No check-in'}${record.check_out_time ? `, checked out at ${new Date(record.check_out_time).toLocaleTimeString()}` : ''}`
              : 'Marked as absent',
            event_date: record.date,
            metadata: {
              attendance_id: record.id,
              check_in_time: record.check_in_time,
              check_out_time: record.check_out_time,
              total_work_hours: record.total_work_hours,
              status: record.status
            },
            duration: record.total_work_hours ? Math.round(record.total_work_hours * 3600) : undefined
          })
        } else if (record.status === 'absent') {
          await createEmployeeTimelineEvent(user, {
            employee_id: data.employee.id,
            event_type: 'attendance_absent',
            title: 'Attendance - Absent',
            description: 'Marked as absent',
            event_date: record.date,
            metadata: {
              attendance_id: record.id,
              status: record.status
            }
          })
        }
      }
    }

    // 4. Sync Leave requests
    if (data.leaveRequests) {
      for (const request of data.leaveRequests) {
        const eventType = request.status === 'approved' ? 'leave_approved'
          : request.status === 'rejected' ? 'leave_rejected'
            : request.status === 'cancelled' ? 'leave_cancelled'
              : 'leave_request'

        await createEmployeeTimelineEvent(user, {
          employee_id: data.employee.id,
          event_type: eventType as EmployeeTimelineEventType,
          title: `Leave Request - ${request.status}`,
          description: `${request.leave_type?.name || 'Leave'} from ${formatDate(new Date(request.start_date))} to ${formatDate(new Date(request.end_date))}${request.reason ? `. Reason: ${request.reason}` : ''}`,
          event_date: request.created_at || request.start_date,
          metadata: {
            leave_request_id: request.id,
            leave_type: request.leave_type?.name ?? null,
            start_date: request.start_date,
            end_date: request.end_date,
            status: request.status,
            reason: request.reason
          }
        })
      }
    }

    // 5. Sync KPIs
    if (data.kpis) {
      for (const kpi of data.kpis) {
        await createEmployeeTimelineEvent(user, {
          employee_id: data.employee.id,
          event_type: 'kpi_created',
          title: `KPI - ${kpi.kpi_template?.name || 'KPI'}`,
          description: `Target: ${kpi.target_value}, Actual: ${kpi.actual_value || 0}, Achievement: ${kpi.achievement_percentage.toFixed(1)}%`,
          event_date: kpi.created_at || new Date().toISOString(),
          metadata: {
            kpi_id: kpi.id,
            kpi_name: kpi.kpi_template?.name ?? null,
            period: kpi.period,
            target_value: kpi.target_value,
            actual_value: kpi.actual_value,
            achievement_percentage: kpi.achievement_percentage,
            status: kpi.status
          }
        })
      }
    }

    // 6. Sync Appraisals
    if (data.appraisals) {
      for (const appraisal of data.appraisals) {
        await createEmployeeTimelineEvent(user, {
          employee_id: data.employee.id,
          event_type: appraisal.status === 'completed' ? 'appraisal_completed' : 'appraisal_created',
          title: `Appraisal - ${appraisal.appraisal_period}`,
          description: `Appraisal period: ${formatDate(new Date(appraisal.start_date))} to ${formatDate(new Date(appraisal.end_date))}. Status: ${appraisal.status}${appraisal.overall_rating ? `. Rating: ${appraisal.overall_rating}/5` : ''}`,
          event_date: appraisal.created_at || appraisal.start_date,
          metadata: {
            appraisal_id: appraisal.id,
            appraisal_period: appraisal.appraisal_period,
            start_date: appraisal.start_date,
            end_date: appraisal.end_date,
            overall_rating: appraisal.overall_rating,
            status: appraisal.status
          }
        })
      }
    }

    // 7. Sync Documents
    if (data.documents) {
      for (const doc of data.documents) {
        await createEmployeeTimelineEvent(user, {
          employee_id: data.employee.id,
          event_type: 'document_uploaded',
          title: `Document Uploaded - ${doc.title}`,
          description: `${doc.document_type}${doc.expiry_date ? `, expires on ${formatDate(new Date(doc.expiry_date))}` : ''}`,
          event_date: doc.created_at,
          metadata: {
            document_id: doc.id,
            document_type: doc.document_type,
            title: doc.title,
            expiry_date: doc.expiry_date
          }
        })
      }
    }
  } catch (error) {
    console.error('Error syncing employee timeline to database:', error)
    // Don't throw - sync failures shouldn't break the UI
  }
}

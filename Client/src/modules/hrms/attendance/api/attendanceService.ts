import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type {
  AttendanceRecord,
  AttendanceSummary,
  AttendanceStatus,
  AttendanceSource
} from '@hrms/types'

export class AttendanceService {
  constructor(private user: CrmUserProfile) { }

  private getAuthHeaders() {
    return getAuthHeaders()
  }

  /**
   * Get attendance records for a user within date range
   */
  async getAttendanceRecords(
    userId: string,
    startDate: Date,
    endDate: Date
  ): Promise<AttendanceRecord[]> {
    try {
      const startDateStr = startDate.toLocaleDateString('en-CA')
      const endDateStr = endDate.toLocaleDateString('en-CA')

      const response = await fetch(`${API_BASE_URL}/api/attendance?userId=${userId}&startDate=${startDateStr}&endDate=${endDateStr}`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) throw new Error('Failed to fetch attendance records')
      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getAttendanceRecords:', error)
      throw error
    }
  }

  /**
   * Get attendance records for multiple users within date range
   */
  async getBulkAttendanceRecords(
    userIds: string[],
    startDate: Date,
    endDate: Date
  ): Promise<AttendanceRecord[]> {
    try {
      if (!userIds || userIds.length === 0) return []
      
      const startDateStr = startDate.toLocaleDateString('en-CA')
      const endDateStr = endDate.toLocaleDateString('en-CA')

      const response = await fetch(`${API_BASE_URL}/api/attendance/bulk?userIds=${userIds.join(',')}&startDate=${startDateStr}&endDate=${endDateStr}`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) throw new Error('Failed to fetch bulk attendance records')
      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getBulkAttendanceRecords:', error)
      throw error
    }
  }

  /**
   * Mark attendance (check-in)
   */
  async markAttendance(
    userId: string,
    checkInTime: Date,
    source: AttendanceSource = 'manual',
    options?: {
      location?: string
      biometric_device_id?: string
      remarks?: string
      /** The working day, when it is not the date of the check-in (night shift). */
      date?: string
      /** What the day is marked as, when it is not a day of work. Leave can be marked ahead. */
      status?: string
    }
  ): Promise<AttendanceRecord> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/check-in`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          userId,
          checkInTime: checkInTime.toISOString(),
          date: checkInTime.toLocaleDateString('en-CA'),
          source,
          ...options
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to mark attendance')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in markAttendance:', error)
      throw error
    }
  }

  /**
   * Mark check-out
   */
  async markCheckOut(
    userId: string,
    attendanceId: string,
    checkOutTime: Date,
    options?: {
      break_duration_minutes?: number
      remarks?: string
    }
  ): Promise<AttendanceRecord> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/check-out`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          userId,
          attendanceId,
          checkOutTime: checkOutTime.toISOString(),
          options
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to mark check-out')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in markCheckOut:', error)
      throw error
    }
  }

  /**
   * Get attendance summary for a month
   */
  async getAttendanceSummary(
    userId: string,
    month: number,
    year: number
  ): Promise<AttendanceSummary> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/summary?userId=${userId}&month=${month}&year=${year}`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) throw new Error('Failed to fetch attendance summary')
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in getAttendanceSummary:', error)
      throw error
    }
  }

  /**
   * Get attendance summary for a custom date range
   */
  async getAttendanceSummaryByDateRange(
    userId: string,
    startDate: Date,
    endDate: Date
  ): Promise<AttendanceSummary> {
    try {
      const startDateStr = startDate.toISOString().split('T')[0]
      const endDateStr = endDate.toISOString().split('T')[0]
      
      const response = await fetch(`${API_BASE_URL}/api/attendance/summary/range?userId=${userId}&startDate=${startDateStr}&endDate=${endDateStr}`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) throw new Error('Failed to fetch attendance summary range')
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in getAttendanceSummaryByDateRange:', error)
      throw error
    }
  }

  /**
   * Update attendance status (for HR/managers)
   */
  async updateAttendanceStatus(
    attendanceId: string,
    status: AttendanceStatus,
    remarks?: string
  ): Promise<AttendanceRecord> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/${attendanceId}/status`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ status, remarks })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update attendance status')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in updateAttendanceStatus:', error)
      throw error
    }
  }
  /**
   * Update attendance record (generic)
   */
  async updateAttendance(
    attendanceId: string,
    data: Partial<{
      status: AttendanceStatus;
      remarks: string | null;
      check_in_time: string;
      check_out_time: string;
      break_duration_minutes: number;
      total_work_hours: number;
    }>
  ): Promise<AttendanceRecord> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/${attendanceId}`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update attendance record')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in updateAttendance:', error)
      throw error
    }
  }
  /**
   * Sync attendance from biometric device
   */
  async syncBiometricAttendance(deviceId: string): Promise<Record<string, unknown>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/biometric/sync/${deviceId}`, {
        method: 'POST',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || error.error || 'Failed to sync biometric data')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in syncBiometricAttendance:', error)
      throw error
    }
  }
}

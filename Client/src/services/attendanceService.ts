import { API_BASE_URL } from '../api'
import type { CrmUserProfile } from '../types/user'
import type {
  AttendanceRecord,
  AttendanceSummary,
  AttendanceStatus,
  AttendanceSource
} from '../types/hrms'

export class AttendanceService {
  constructor(private user: CrmUserProfile) { }

  private getAuthHeaders(): HeadersInit {
    const savedSession = localStorage.getItem('user_session')
    let userId = ''
    let userRole = ''

    if (savedSession) {
      try {
        const session = JSON.parse(savedSession)
        userId = session.user_id || ''
        userRole = session.role || ''
      } catch (e) {
        console.error('Error parsing session:', e)
      }
    }

    return {
      'Content-Type': 'application/json',
      'X-User-Id': userId,
      'X-User-Role': userRole,
    }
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
      const startDateStr = startDate.toISOString().split('T')[0]
      const endDateStr = endDate.toISOString().split('T')[0]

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
    }
  ): Promise<AttendanceRecord> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/check-in`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          userId,
          checkInTime: checkInTime.toISOString(),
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
}

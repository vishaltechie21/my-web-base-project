import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  AttendanceRecord,
  AttendanceSummary,
  AttendanceStatus,
  AttendanceSource,
  WorkingDayPlan,
  WeekDay
} from '../types/hrms'

const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export class AttendanceService {
  constructor(private user: CrmUserProfile) { }

  /**
   * Get attendance records for a user within date range
   */
  async getAttendanceRecords(
    userId: string,
    startDate: Date,
    endDate: Date
  ): Promise<AttendanceRecord[]> {
    try {
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You do not have permission to view this attendance data')
      }

      const startDateStr = formatLocalDate(startDate)
      const endDateStr = formatLocalDate(endDate)

      const { data, error } = await supabase
        .from('attendance')
        .select('*')
        .eq('user_id', userId)
        .gte('date', startDateStr)
        .lte('date', endDateStr)
        .order('date', { ascending: false })

      if (error) {
        console.error('Error fetching attendance records:', error)
        throw new Error(`Failed to fetch attendance records: ${error.message}`)
      }

      return (data as AttendanceRecord[]) || []
    } catch (error) {
      console.error('Error in getAttendanceRecords:', error)
      throw error
    }
  }

  /**
   * Get attendance records for multiple users within date range (Bulk)
   */
  async getBulkAttendanceRecords(
    userIds: string[],
    startDate: Date,
    endDate: Date
  ): Promise<AttendanceRecord[]> {
    try {
      if (userIds.length === 0) return []

      const startDateStr = formatLocalDate(startDate)
      const endDateStr = formatLocalDate(endDate)

      const { data, error } = await supabase
        .from('attendance')
        .select('*')
        .in('user_id', userIds)
        .gte('date', startDateStr)
        .lte('date', endDateStr)
        .order('date', { ascending: false })

      if (error) {
        console.error('Error fetching bulk attendance records:', error)
        throw new Error(`Failed to fetch bulk attendance records: ${error.message}`)
      }

      return (data as AttendanceRecord[]) || []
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
    }
  ): Promise<AttendanceRecord> {
    try {
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You can only mark your own attendance')
      }

      // Working day validation
      const employeePlan = await this.getEmployeeWorkingDayPlan(userId)
      if (employeePlan) {
        const dayOfWeek = checkInTime.getDay() as WeekDay
        if (!employeePlan.working_days.includes(dayOfWeek)) {
          const dayNames: Record<number, string> = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' }
          throw new Error(`Cannot mark attendance on ${dayNames[dayOfWeek]} — it is a non-working day per your plan (${employeePlan.plan_name}).`)
        }
      }

      const date = formatLocalDate(checkInTime)

      // Check if attendance already exists for this date
      const { data: existing } = await supabase
        .from('attendance')
        .select('id')
        .eq('user_id', userId)
        .eq('date', date)
        .single()

      if (existing) {
        throw new Error('Attendance already marked for this date')
      }

      const { data, error } = await supabase
        .from('attendance')
        .insert({
          user_id: userId,
          date,
          check_in_time: checkInTime.toISOString(),
          attendance_source: source,
          status: 'present',
          biometric_device_id: options?.biometric_device_id || null,
          location: options?.location || null,
          remarks: options?.remarks || null,
          break_duration_minutes: 0
        })
        .select()
        .single()

      if (error) {
        console.error('Error marking attendance:', error)
        throw new Error(`Failed to mark attendance: ${error.message}`)
      }

      return data as AttendanceRecord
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
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You can only mark your own check-out')
      }

      // Get existing attendance record
      const { data: attendance, error: fetchError } = await supabase
        .from('attendance')
        .select('*')
        .eq('id', attendanceId)
        .eq('user_id', userId)
        .single()

      if (fetchError || !attendance) {
        throw new Error('Attendance record not found')
      }

      if (attendance.check_out_time) {
        throw new Error('Check-out already marked for this attendance')
      }

      // Calculate total work hours
      if (!attendance.check_in_time) {
        throw new Error('Cannot check out without a check-in time')
      }
      const checkIn = new Date(attendance.check_in_time)
      const checkOut = checkOutTime
      const breakMinutes = options?.break_duration_minutes || 0
      const workMinutes = (checkOut.getTime() - checkIn.getTime()) / (1000 * 60) - breakMinutes
      const workHours = workMinutes / 60

      const { data, error } = await supabase
        .from('attendance')
        .update({
          check_out_time: checkOutTime.toISOString(),
          break_duration_minutes: breakMinutes,
          total_work_hours: Math.round(workHours * 100) / 100,
          remarks: options?.remarks || attendance.remarks
        })
        .eq('id', attendanceId)
        .select()
        .single()

      if (error) {
        console.error('Error marking check-out:', error)
        throw new Error(`Failed to mark check-out: ${error.message}`)
      }

      return data as AttendanceRecord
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
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You do not have permission to view this attendance summary')
      }

      const startDate = new Date(year, month - 1, 1)
      const endDate = new Date(year, month, 0)

      const { data, error } = await supabase
        .from('attendance')
        .select('status, total_work_hours, remarks')
        .eq('user_id', userId)
        .gte('date', startDate.toISOString().split('T')[0])
        .lte('date', endDate.toISOString().split('T')[0])

      if (error) {
        console.error('Error fetching attendance summary:', error)
        throw new Error(`Failed to fetch attendance summary: ${error.message}`)
      }

      const records = (data as Array<{ status: AttendanceStatus; total_work_hours: number | null; remarks: string | null }>) || []

      const earlyDays = records.filter((r) => r.remarks?.includes('Early')).length
      const onTimeDays = records.filter((r) => r.remarks?.includes('On Time')).length
      const lateDays = records.filter((r) => r.remarks?.includes('Late')).length

      // Late penalty: every 3 lates → deduct half shift hours
      // We need shift info for exact calc, but we can compute penalty count here
      // Actual hours deduction is done at display-time using shift data
      const latePenaltyCount = Math.floor(lateDays / 3)

      const summary: AttendanceSummary = {
        total_days: records.length,
        present_days: records.filter((r) => r.status === 'present').length,
        absent_days: records.filter((r) => r.status === 'absent').length,
        half_days: records.filter((r) => r.status === 'half_day').length,
        on_leave_days: records.filter((r) => r.status === 'on_leave').length,
        total_work_hours: records.reduce((sum, r) => sum + (r.total_work_hours || 0), 0),
        average_work_hours: 0,
        early_days: earlyDays,
        on_time_days: onTimeDays,
        late_days: lateDays,
        late_penalty_hours: latePenaltyCount // multiplied by half-shift hours at display time
      }

      if (summary.present_days > 0) {
        summary.average_work_hours = summary.total_work_hours / summary.present_days
      }

      return summary
    } catch (error) {
      console.error('Error in getAttendanceSummary:', error)
      throw error
    }
  }

  /**
   * Get attendance summary for a custom date range (e.g. last 30 days)
   */
  async getAttendanceSummaryByDateRange(
    userId: string,
    startDate: Date,
    endDate: Date
  ): Promise<AttendanceSummary> {
    try {
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You do not have permission to view this attendance summary')
      }

      const startDateStr = formatLocalDate(startDate)
      const endDateStr = formatLocalDate(endDate)

      const { data, error } = await supabase
        .from('attendance')
        .select('status, total_work_hours, remarks')
        .eq('user_id', userId)
        .gte('date', startDateStr)
        .lte('date', endDateStr)

      if (error) {
        console.error('Error fetching attendance summary by range:', error)
        throw new Error(`Failed to fetch attendance summary: ${error.message}`)
      }

      const records = (data as Array<{ status: AttendanceStatus; total_work_hours: number | null; remarks: string | null }>) || []

      const earlyDays = records.filter((r) => r.remarks?.includes('Early')).length
      const onTimeDays = records.filter((r) => r.remarks?.includes('On Time')).length
      const lateDays = records.filter((r) => r.remarks?.includes('Late')).length
      const latePenaltyCount = Math.floor(lateDays / 3)

      const summary: AttendanceSummary = {
        total_days: records.length,
        present_days: records.filter((r) => r.status === 'present').length,
        absent_days: records.filter((r) => r.status === 'absent').length,
        half_days: records.filter((r) => r.status === 'half_day').length,
        on_leave_days: records.filter((r) => r.status === 'on_leave').length,
        total_work_hours: records.reduce((sum, r) => sum + (r.total_work_hours || 0), 0),
        average_work_hours: 0,
        early_days: earlyDays,
        on_time_days: onTimeDays,
        late_days: lateDays,
        late_penalty_hours: latePenaltyCount
      }

      if (summary.present_days > 0) {
        summary.average_work_hours = summary.total_work_hours / summary.present_days
      }

      return summary
    } catch (error) {
      console.error('Error in getAttendanceSummaryByDateRange:', error)
      throw error
    }
  }

  /**
   * Sync biometric attendance (called from backend)
   */
  async syncBiometricAttendance(deviceId: string): Promise<{
    records_processed: number
    records_synced: number
  }> {
    try {
      // This should be called from the backend service
      // Frontend can trigger it via API call
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002'

      const response = await fetch(`${API_BASE_URL}/api/biometric/sync/${deviceId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Failed to sync biometric attendance')
      }

      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in syncBiometricAttendance:', error)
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
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to update attendance status')
      }

      const { data, error } = await supabase
        .from('attendance')
        .update({
          status,
          remarks: remarks || null
        })
        .eq('id', attendanceId)
        .select()
        .single()

      if (error) {
        console.error('Error updating attendance status:', error)
        throw new Error(`Failed to update attendance status: ${error.message}`)
      }

      return data as AttendanceRecord
    } catch (error) {
      console.error('Error in updateAttendanceStatus:', error)
      throw error
    }
  }

  /**
   * Get an employee's assigned working day plan (if any)
   */
  private async getEmployeeWorkingDayPlan(userId: string): Promise<WorkingDayPlan | null> {
    try {
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('working_day_plan_id')
        .eq('id', userId)
        .single()

      if (userError || !user || !user.working_day_plan_id) return null

      const { data: plan, error: planError } = await supabase
        .from('working_day_plans')
        .select('*')
        .eq('id', user.working_day_plan_id)
        .single()

      if (planError || !plan) return null
      return plan as WorkingDayPlan
    } catch {
      return null
    }
  }
}


import { supabase } from '../config/database.js';

export class AttendanceService {
  /**
   * Get attendance records for a user within date range
   */
  static async getAttendanceRecords(userId: string, startDate: string, endDate: string): Promise<unknown[]> {
    const { data, error } = await supabase
      .from('attendance')
      .select('*')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  /**
   * Get attendance records for multiple users within date range
   */
  static async getBulkAttendanceRecords(userIds: string[], startDate: string, endDate: string): Promise<unknown[]> {
    const { data, error } = await supabase
      .from('attendance')
      .select('*')
      .in('user_id', userIds)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  /**
   * Mark attendance (check-in)
   */
  static async markAttendance(userId: string, data: { checkInTime: string; source?: string; location?: string; biometric_device_id?: string; remarks?: string }): Promise<unknown> {
    const { checkInTime, source = 'manual', location, biometric_device_id, remarks } = data;
    const date = checkInTime.split('T')[0];

    // Check if attendance already exists for this date
    const { data: existing } = await supabase
      .from('attendance')
      .select('id')
      .eq('user_id', userId)
      .eq('date', date)
      .single();

    if (existing) {
      throw new Error('Attendance already marked for this date');
    }

    const { data: inserted, error } = await supabase
      .from('attendance')
      .insert({
        user_id: userId,
        date,
        check_in_time: checkInTime,
        attendance_source: source,
        status: 'present',
        biometric_device_id: biometric_device_id || null,
        location: location || null,
        remarks: remarks || null,
        break_duration_minutes: 0
      })
      .select()
      .single();

    if (error) throw error;
    return inserted;
  }

  /**
   * Mark check-out
   */
  static async markCheckOut(userId: string, attendanceId: string, checkOutTime: string, options?: { break_duration_minutes?: number; remarks?: string }): Promise<unknown> {
    const { data: attendance, error: fetchError } = await supabase
      .from('attendance')
      .select('*')
      .eq('id', attendanceId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !attendance) {
      throw new Error('Attendance record not found');
    }

    if (attendance.check_out_time) {
      throw new Error('Check-out already marked for this attendance');
    }

    // Calculate total work hours
    const checkIn = new Date(attendance.check_in_time);
    const checkOut = new Date(checkOutTime);
    const breakMinutes = options?.break_duration_minutes || 0;
    const workMinutes = (checkOut.getTime() - checkIn.getTime()) / (1000 * 60) - breakMinutes;
    const workHours = workMinutes / 60;

    const { data: updated, error } = await supabase
      .from('attendance')
      .update({
        check_out_time: checkOutTime,
        break_duration_minutes: breakMinutes,
        total_work_hours: Math.round(workHours * 100) / 100,
        remarks: options?.remarks || attendance.remarks
      })
      .eq('id', attendanceId)
      .select()
      .single();

    if (error) throw error;
    return updated;
  }

  /**
   * Get attendance summary for a month
   */
  static async getAttendanceSummary(userId: string, month: number, year: number): Promise<unknown> {
    const startDate = new Date(year, month - 1, 1).toISOString().split('T')[0];
    const endDate = new Date(year, month, 0).toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('attendance')
      .select('status, total_work_hours')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate);

    if (error) throw error;

    const records = (data || []) as Array<{ status: string; total_work_hours: number | null }>;
    const summary = {
      total_days: records.length,
      present_days: records.filter(r => r.status === 'present').length,
      absent_days: records.filter(r => r.status === 'absent').length,
      half_days: records.filter(r => r.status === 'half_day').length,
      on_leave_days: records.filter(r => r.status === 'on_leave').length,
      total_work_hours: records.reduce((sum, r) => sum + (r.total_work_hours || 0), 0),
      average_work_hours: 0
    };

    if (summary.present_days > 0) {
      summary.average_work_hours = summary.total_work_hours / summary.present_days;
    }

    return summary;
  }

  /**
   * Update attendance status
   */
  static async updateAttendanceStatus(attendanceId: string, status: string, remarks?: string): Promise<unknown> {
    return this.updateAttendance(attendanceId, { status, remarks: remarks || null });
  }

  /**
   * Update attendance record (generic)
   */
  static async updateAttendance(attendanceId: string, data: Partial<{ status: string; remarks: string | null; check_in_time: string; check_out_time: string; break_duration_minutes: number; total_work_hours: number }>): Promise<unknown> {
    const { data: updated, error } = await supabase
      .from('attendance')
      .update(data)
      .eq('id', attendanceId)
      .select()
      .single();

    if (error) throw error;
    return updated;
  }
}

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

    // 1. Working day validation
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('working_day_plan_id, shift_id')
      .eq('id', userId)
      .single();

    if (userError) throw new Error('User not found');

    if (userData?.working_day_plan_id) {
      const { data: plan } = await supabase
        .from('working_day_plans')
        .select('*')
        .eq('id', userData.working_day_plan_id)
        .single();

      if (plan) {
        const checkInDate = new Date(checkInTime);
        const dayOfWeek = checkInDate.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
        
        if (!plan.working_days.includes(dayOfWeek)) {
          const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          throw new Error(`Cannot mark attendance on ${dayNames[dayOfWeek]} — it is a non-working day per your plan (${plan.plan_name}).`);
        }
      }
    }

    // 2. Check if attendance already exists for this date
    const { data: existing } = await supabase
      .from('attendance')
      .select('id')
      .eq('user_id', userId)
      .eq('date', date)
      .single();

    if (existing) {
      throw new Error('Attendance already marked for this date');
    }

    // Calculate automatic remark if not provided
    let finalRemarks = remarks;
    if (!finalRemarks && userData?.shift_id) {
      const { data: shift } = await supabase
        .from('working_shifts')
        .select('start_time, grace_minutes')
        .eq('id', userData.shift_id)
        .single();

      if (shift && shift.start_time) {
        finalRemarks = AttendanceService.calculateAttendanceRemark(checkInTime, shift);
      }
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
        remarks: finalRemarks || null,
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
      .select('status, total_work_hours, remarks')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate);

    if (error) throw error;

    const records = (data || []) as Array<{ status: string; total_work_hours: number | null; remarks: string | null }>;
    const present_days = records.filter(r => r.status === 'present').length;
    const total_work_hours = records.reduce((sum, r) => sum + (r.total_work_hours || 0), 0);

    const late_days = records.filter(r => r.remarks?.includes('Late')).length;
    const early_days = records.filter(r => r.remarks?.includes('Early')).length;
    const on_time_days = records.filter(r => r.remarks?.includes('On Time')).length;

    const summary = {
      total_days: records.length,
      present_days,
      absent_days: records.filter(r => r.status === 'absent').length,
      half_days: records.filter(r => r.status === 'half_day').length,
      on_leave_days: records.filter(r => r.status === 'on_leave').length,
      total_work_hours,
      average_work_hours: present_days > 0 ? total_work_hours / present_days : 0,
      early_days,
      on_time_days,
      late_days,
      late_penalty_hours: 0 // calculated on the client using shift data
    };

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
    // If times are being updated, we should recalculate work hours if possible
    if (data.check_in_time || data.check_out_time || data.remarks === null || data.remarks === undefined || data.remarks === '') {
      // Fetch current record to get missing time if only one is provided
      const { data: current } = await supabase
        .from('attendance')
        .select('user_id, check_in_time, check_out_time, break_duration_minutes, remarks')
        .eq('id', attendanceId)
        .single();

      if (current) {
        // Handle work hours recalculation
        if (data.check_in_time || data.check_out_time) {
          const checkIn = new Date(data.check_in_time || current.check_in_time);
          const checkOutStr = data.check_out_time || current.check_out_time;
          
          if (checkOutStr) {
            const checkOut = new Date(checkOutStr);
            const breakMinutes = data.break_duration_minutes !== undefined ? data.break_duration_minutes : (current.break_duration_minutes || 0);
            
            const workMinutes = (checkOut.getTime() - checkIn.getTime()) / (1000 * 60) - breakMinutes;
            const workHours = workMinutes / 60;
            data.total_work_hours = Math.max(0, Math.round(workHours * 100) / 100);
          }
        }

        // Handle auto-remarks calculation on update if remarks are missing/cleared
        if (!data.remarks && (!current.remarks || data.remarks === null || data.remarks === '')) {
          try {
            const { data: userData } = await supabase
              .from('users')
              .select('shift_id')
              .eq('id', current.user_id)
              .single();

            if (userData?.shift_id) {
              const { data: shift } = await supabase
                .from('working_shifts')
                .select('start_time, grace_minutes')
                .eq('id', userData.shift_id)
                .single();

              if (shift) {
                const checkInTime = data.check_in_time || current.check_in_time;
                if (checkInTime) {
                  data.remarks = this.calculateAttendanceRemark(checkInTime, shift);
                }
              }
            }
          } catch (err) {
            console.error('Error auto-calculating remark on update:', err);
          }
        }
      }
    }

    const { data: updated, error } = await supabase
      .from('attendance')
      .update(data)
      .eq('id', attendanceId)
      .select()
      .single();

    if (error) throw error;
    return updated;
  }
  /**
   * Calculate attendance remark based on shift start time and grace minutes
   */
  static calculateAttendanceRemark(checkInTime: string | Date, shift: { start_time: string; grace_minutes: number }): string {
    try {
      const checkInDate = typeof checkInTime === 'string' ? new Date(checkInTime) : checkInTime;
      
      // Format to HH:mm in IST (Asia/Kolkata) - standard for Indian operations
      const timeInIST = checkInDate.toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata'
      });

      const [checkInHours = 0, checkInMinutes = 0] = timeInIST.split(':').map(Number);
      const checkInTotalMinutes = checkInHours * 60 + checkInMinutes;

      const [shiftStartHours = 0, shiftStartMinutes = 0] = shift.start_time.split(':').map(Number);
      const shiftStartTotalMinutes = shiftStartHours * 60 + shiftStartMinutes;
      const graceTotalMinutes = shiftStartTotalMinutes + (shift.grace_minutes || 0);

      if (checkInTotalMinutes < shiftStartTotalMinutes) {
        return 'Arrived Early';
      } else if (checkInTotalMinutes <= graceTotalMinutes) {
        return 'Arrived On Time';
      } else {
        return 'Arrived Late';
      }
    } catch (err) {
      console.error('Error calculating attendance remark:', err);
      return '';
    }
  }
}

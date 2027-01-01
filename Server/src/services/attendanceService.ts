import { attendanceDay } from '../utils/attendanceDay.js';
import { amount, fail, instant, isUuid } from '../utils/inputChecks.js';
import { indiaClock, minutesAfterStart } from '../utils/shiftDay.js';
import { supabase } from '../config/database.js';
import { readAllRows, ServiceError } from '../utils/serviceHelpers.js';

const ALREADY_MARKED = 'Attendance already marked for this date';
const ALREADY_LEFT = 'Check-out already marked for this attendance';
/** What may be corrected on a record. Whose it is and which day it is for never change. */
const EDITABLE = ['status', 'remarks', 'check_in_time', 'check_out_time', 'break_duration_minutes', 'total_work_hours'] as const;
/** What a day can be marked as, besides present. */
const DAY_STATUSES = ['present', 'absent', 'half_day', 'on_leave', 'short_leave'];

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
    // 40 people for a month are more than the database sends at once.
    return readAllRows((from, to) =>
      supabase
        .from('attendance')
        .select('*')
        .in('user_id', userIds)
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: false })
        .order('id')
        .range(from, to)
    );
  }

  /**
   * Mark attendance (check-in)
   */
  static async markAttendance(userId: string, data: { checkInTime: string; date?: string; status?: string; source?: string; location?: string; biometric_device_id?: string; remarks?: string }): Promise<unknown> {
    const { source = 'manual', location, biometric_device_id, remarks, status = 'present' } = data;
    const checkInTime = (instant(data.checkInTime, 'The check-in') ?? fail('Enter the check-in time')).toISOString();
    const { date, weekday: dayOfWeek } = attendanceDay(checkInTime, data.date);
    if (!DAY_STATUSES.includes(status)) fail('Choose the status from the list');
    // Leave can be marked ahead. Nobody can already be at work on a later day.
    if (status === 'present' && date > indiaClock(new Date()).date) fail('You cannot check in for a day that is not here yet');

    // 1. Working day validation
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('working_day_plan_id, shift_id')
      .eq('id', userId)
      .single();

    if (userError) throw new ServiceError('Employee not found', 404);

    if (userData?.working_day_plan_id) {
      const { data: plan } = await supabase
        .from('working_day_plans')
        .select('*')
        .eq('id', userData.working_day_plan_id)
        .single();

      if (plan) {
        if (!plan.working_days.includes(dayOfWeek)) {
          const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          fail(`Cannot mark attendance on ${dayNames[dayOfWeek]} — it is a non-working day per your plan (${plan.plan_name}).`);
        }
      }
    }

    // 2. Check if attendance already exists for this date
    const { data: existing } = await supabase
      .from('attendance')
      .select('id')
      .eq('user_id', userId)
      .eq('date', date)
      .maybeSingle();

    if (existing) throw new ServiceError(ALREADY_MARKED, 409);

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
        status,
        biometric_device_id: biometric_device_id || null,
        location: location || null,
        remarks: finalRemarks || null,
        break_duration_minutes: 0
      })
      .select()
      .single();

    // A double click: the other request saved the same day first.
    if (error?.code === '23505') throw new ServiceError(ALREADY_MARKED, 409);
    if (error) throw error;
    return inserted;
  }

  /**
   * Mark check-out
   */
  static async markCheckOut(userId: string, attendanceId: string, checkOutTime: string, options?: { break_duration_minutes?: number; remarks?: string }): Promise<unknown> {
    const checkOut = instant(checkOutTime, 'The check-out') ?? fail('Enter the check-out time');
    const { data: attendance, error: fetchError } = isUuid(attendanceId)
      ? await supabase.from('attendance').select('*').eq('id', attendanceId).eq('user_id', userId).maybeSingle()
      : { data: null, error: null };

    if (fetchError) throw fetchError;
    if (!attendance) throw new ServiceError('Attendance record not found', 404);
    if (attendance.check_out_time) throw new ServiceError(ALREADY_LEFT, 409);

    // Calculate total work hours
    const checkIn = new Date(attendance.check_in_time);
    if (checkOut <= checkIn) fail('The check-out time is before the check-in time');
    const breakMinutes = amount(options?.break_duration_minutes, 'The break', 0);
    const workMinutes = (checkOut.getTime() - checkIn.getTime()) / (1000 * 60) - breakMinutes;
    const workHours = workMinutes / 60;

    const { data: updated, error } = await supabase
      .from('attendance')
      .update({
        check_out_time: checkOut.toISOString(),
        break_duration_minutes: breakMinutes,
        total_work_hours: Math.round(workHours * 100) / 100,
        remarks: options?.remarks || attendance.remarks
      })
      .eq('id', attendanceId)
      .is('check_out_time', null)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!updated) throw new ServiceError(ALREADY_LEFT, 409);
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

  /** Whose record this is. */
  static async ownerOf(attendanceId: string): Promise<string> {
    const { data, error } = isUuid(attendanceId)
      ? await supabase.from('attendance').select('user_id').eq('id', attendanceId).maybeSingle()
      : { data: null, error: null };
    if (error) throw error;
    if (!data) throw new ServiceError('Attendance record not found', 404);
    return data.user_id;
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
  static async updateAttendance(attendanceId: string, input: Partial<{ status: string; remarks: string | null; check_in_time: string; check_out_time: string; break_duration_minutes: number; total_work_hours: number }>): Promise<unknown> {
    const data: typeof input = Object.fromEntries(EDITABLE.filter((key) => input[key] !== undefined).map((key) => [key, input[key]]));
    instant(data.check_in_time, 'The check-in');
    instant(data.check_out_time, 'The check-out');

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
      const late = minutesAfterStart(new Date(checkInTime), shift.start_time);
      if (late < 0) return 'Arrived Early';
      return late <= (shift.grace_minutes || 0) ? 'Arrived On Time' : 'Arrived Late';
    } catch (err) {
      console.error('Error calculating attendance remark:', err);
      return '';
    }
  }
}

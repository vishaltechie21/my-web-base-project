
import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class AttendanceController {
  /**
   * Fetch processed attendance for an individual employee
   * GET /api/attendance/:employeeId?range=current|previous|both
   */
  static async getProcessedAttendance(req: Request, res: Response): Promise<void> {
    try {
      const { employeeId } = req.params;
      const { range = 'current' } = req.query;

      if (!employeeId) {
        res.status(400).json({ success: false, message: 'Missing employeeId' });
        return;
      }

      // 1. Find the user_id for this employeeId (string code like MG02)
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id, name, employee_id')
        .ilike('employee_id', employeeId)
        .maybeSingle();

      if (userError || !userData) {
        res.status(404).json({ success: false, message: `Employee with ID ${employeeId} not found` });
        return;
      }

      const userId = userData.id;
      const now = new Date();
      
      interface ProcessedAttendance {
        date: string;
        checkIn: string;
        checkOut: string | null;
        totalHours: number;
        status: 'complete' | 'incomplete';
        remarks: string | null;
        source: string | null;
      }

      interface AttendanceRecord {
        date: string;
        check_in_time: string;
        check_out_time: string | null;
        total_work_hours: number | null;
        remarks: string | null;
        attendance_source: string | null;
      }

      let currentMonthData: ProcessedAttendance[] = [];
      let previousMonthData: ProcessedAttendance[] = [];

      // Helper to transform and process records for simplified API response
      const processRecords = (records: AttendanceRecord[]): ProcessedAttendance[] => {
        return records.map(r => ({
          date: r.date,
          checkIn: r.check_in_time,
          checkOut: r.check_out_time || null,
          totalHours: r.total_work_hours || 0,
          status: r.check_out_time ? 'complete' : 'incomplete',
          remarks: r.remarks,
          source: r.attendance_source
        }));
      };

      // Helper to fetch for a specific range
      const fetchRange = async (start: Date, end: Date) => {
        const { data, error } = await supabase
          .from('attendance')
          .select('*')
          .eq('user_id', userId)
          .gte('date', start.toISOString().split('T')[0])
          .lte('date', end.toISOString().split('T')[0])
          .order('date', { ascending: true });

        if (error) throw error;
        return processRecords(data || []);
      };

      const queryStart = req.query.startDate as string;
      const queryEnd = req.query.endDate as string;

      if (queryStart && queryEnd) {
        // Custom Date Range
        const start = new Date(queryStart);
        const end = new Date(queryEnd);
        const customData = await fetchRange(start, end);
        
        res.json({
          success: true,
          employeeId: userData.employee_id,
          employeeName: userData.name,
          startDate: queryStart,
          endDate: queryEnd,
          data: customData
        });
        return;
      }

      // 3. Preset Ranges
      if (range === 'current' || range === 'both') {
        const firstDayCurrent = new Date(now.getFullYear(), now.getMonth(), 1);
        const today = new Date(now);
        currentMonthData = await fetchRange(firstDayCurrent, today);
      }

      if (range === 'previous' || range === 'both') {
        const firstDayPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const lastDayPrev = new Date(now.getFullYear(), now.getMonth(), 0);
        previousMonthData = await fetchRange(firstDayPrev, lastDayPrev);
      }

      // Format response
      if (range === 'both') {
        res.json({
          success: true,
          employeeId: userData.employee_id,
          employeeName: userData.name,
          currentMonth: currentMonthData,
          previousMonth: previousMonthData
        });
      } else if (range === 'current') {
        res.json({
          success: true,
          employeeId: userData.employee_id,
          employeeName: userData.name,
          data: currentMonthData
        });
      } else {
        res.json({
          success: true,
          employeeId: userData.employee_id,
          employeeName: userData.name,
          data: previousMonthData
        });
      }

    } catch (error) {
      console.error('Error in getProcessedAttendance:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}

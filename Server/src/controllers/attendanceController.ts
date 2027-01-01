
import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { AttendanceService } from '../services/attendanceService.js';
import {
  assertPersonalHrmsSelfAccess,
  excludeHrmsTeamOnlyFromIds,
} from '../authorization/hrmsTeamOnly.js';
import { assertManagesStaff, ATTENDANCE_PERMISSIONS, companyOf, findStaff, personToWriteFor } from '../authorization/hrmsCompany.js';
import type { CustomRequest } from '../middleware/auth.js';
import { sendError } from '../utils/sendError.js';

function getRequestContext(req: Request): { userId: string | null; userRole: string | null } {
  const typed = req as any;
  return {
    userId: typed.userId ?? null,
    userRole: typed.userRole ?? null
  };
}

/** Only those who look after staff correct a record, and only in their own company. */
async function assertMayCorrect(req: Request, attendanceId: string): Promise<void> {
  await assertManagesStaff(req as CustomRequest, ATTENDANCE_PERMISSIONS);
  await findStaff(req as CustomRequest, await AttendanceService.ownerOf(attendanceId));
}

export class AttendanceController {
  /**
   * Get records
   * GET /api/attendance
   */
  static async getAttendanceRecords(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const targetUserId = (await findStaff(req as CustomRequest, req.query.userId || userId)).id;
      if (userRole === 'agent' && targetUserId !== userId) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const personalAccess = await assertPersonalHrmsSelfAccess(targetUserId, userId);
      if (!personalAccess.allowed) {
        res.status(403).json({ success: false, error: personalAccess.message });
        return;
      }
      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;
      const data = await AttendanceService.getAttendanceRecords(targetUserId, startDate, endDate);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Get bulk records
   * GET /api/attendance/bulk
   */
  static async getBulkAttendanceRecords(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      
      const userIdsQuery = req.query.userIds as string;
      if (!userIdsQuery) {
        res.status(400).json({ success: false, error: 'userIds parameter is required' });
        return;
      }

      const userIds = userIdsQuery.split(',').map(id => id.trim()).filter(Boolean);
      const rosterUserIds = await excludeHrmsTeamOnlyFromIds(userIds, companyOf(req as CustomRequest));
      
      if (userRole === 'agent' && (rosterUserIds.length > 1 || rosterUserIds[0] !== userId)) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;
      
      const data = await AttendanceService.getBulkAttendanceRecords(rosterUserIds, startDate, endDate);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Mark attendance (check-in)
   * POST /api/attendance/check-in
   */
  static async markAttendance(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const targetUserId = await personToWriteFor(req as CustomRequest, req.body.userId, ATTENDANCE_PERMISSIONS);
      const personalAccess = await assertPersonalHrmsSelfAccess(targetUserId, userId);
      if (!personalAccess.allowed) {
        res.status(403).json({ success: false, error: personalAccess.message });
        return;
      }
      // Marking a day as leave or half day is for those who look after staff.
      if (req.body.status) await assertManagesStaff(req as CustomRequest, ATTENDANCE_PERMISSIONS);
      const data = await AttendanceService.markAttendance(targetUserId, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Get attendance summary for multiple users within range
   * GET /api/attendance/summary/range
   */
  static async getAttendanceSummaryRange(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (userRole === 'agent') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      
      const userIdsQuery = req.query.userIds as string;
      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;

      if (!userIdsQuery || !startDate || !endDate) {
        res.status(400).json({ success: false, error: 'userIds, startDate, and endDate are required' });
        return;
      }

      const userIds = userIdsQuery.split(',').map(id => id.trim()).filter(Boolean);
      const rosterUserIds = await excludeHrmsTeamOnlyFromIds(userIds, companyOf(req as CustomRequest));
      
      const results: Record<string, any> = {};
      
      // Fetch summaries for each user in the list
      await Promise.all(rosterUserIds.map(async (uid) => {
        const parts = startDate.split('-').map(Number);
        const y = parts[0];
        const m = parts[1];
        if (typeof y !== 'number' || typeof m !== 'number' || isNaN(y) || isNaN(m)) {
          results[uid] = { error: 'Invalid date format' };
          return;
        }
        results[uid] = await AttendanceService.getAttendanceSummary(uid, m, y);
      }));

      res.json({ success: true, data: results });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Mark check-out
   * POST /api/attendance/check-out
   */
  static async markCheckOut(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const targetUserId = await personToWriteFor(req as CustomRequest, req.body.userId, ATTENDANCE_PERMISSIONS);
      const personalAccess = await assertPersonalHrmsSelfAccess(targetUserId, userId);
      if (!personalAccess.allowed) {
        res.status(403).json({ success: false, error: personalAccess.message });
        return;
      }
      const { attendanceId, checkOutTime, options } = req.body;
      const data = await AttendanceService.markCheckOut(targetUserId, attendanceId, checkOutTime, options);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Get summary
   * GET /api/attendance/summary
   */
  static async getAttendanceSummary(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const targetUserId = (await findStaff(req as CustomRequest, req.query.userId || userId)).id;
      const personalAccess = await assertPersonalHrmsSelfAccess(targetUserId, userId);
      if (!personalAccess.allowed) {
        res.status(403).json({ success: false, error: personalAccess.message });
        return;
      }
      const month = parseInt(req.query.month as string) || new Date().getMonth() + 1;
      const year = parseInt(req.query.year as string) || new Date().getFullYear();
      const data = await AttendanceService.getAttendanceSummary(targetUserId, month, year);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Update status
   * PATCH /api/attendance/:id/status
   */
  static async updateAttendanceStatus(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (userRole === 'agent') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { id } = req.params;
      const { status, remarks } = req.body;
      if (!status) {
        res.status(400).json({ success: false, error: 'Status is required' });
        return;
      }
      await assertMayCorrect(req, id as string);
      const data = await AttendanceService.updateAttendanceStatus(id as string, status as string, remarks as string);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Update attendance record (generic)
   * PATCH /api/attendance/:id
   */
  static async updateAttendance(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (userRole === 'agent') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { id } = req.params;
      await assertMayCorrect(req, id as string);
      const data = await AttendanceService.updateAttendance(id as string, req.body);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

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
      const company = companyOf(req as CustomRequest);
      let search = supabase.from('users').select('id, name, employee_id').ilike('employee_id', employeeId);
      // Two companies may use the same code.
      if (company) search = search.eq('organization_id', company);
      const { data: userData, error: userError } = await search.maybeSingle();

      if (userError || !userData) {
        res.status(404).json({ success: false, message: `Employee with ID ${employeeId} not found` });
        return;
      }

      const userId = userData.id;
      const now = new Date();
      
      let currentMonthData: any[] = [];
      let previousMonthData: any[] = [];

      // Helper to transform and process records for simplified API response
      const processRecords = (records: any[]) => {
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
      sendError(res, error);
    }
  }
}


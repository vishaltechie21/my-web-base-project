import { Request, Response } from 'express';
import { AttendanceService } from '../services/attendanceService.js';

type AuthenticatedRequest = Request & {
  userId?: string | null;
  userRole?: string | null;
}

function getRequestContext(req: Request): { userId: string | null; userRole: string | null } {
  const typed = req as AuthenticatedRequest;
  return {
    userId: typed.userId ?? null,
    userRole: typed.userRole ?? null
  };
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
      const targetUserId = req.query.userId as string || userId;
      if (userRole === 'agent' && targetUserId !== userId) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;
      const data = await AttendanceService.getAttendanceRecords(targetUserId, startDate, endDate);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      
      if (userRole === 'agent' && (userIds.length > 1 || userIds[0] !== userId)) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;
      
      const data = await AttendanceService.getBulkAttendanceRecords(userIds, startDate, endDate);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const targetUserId = req.body.userId || userId;
      const data = await AttendanceService.markAttendance(targetUserId, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const { attendanceId, checkOutTime, options } = req.body;
      const targetUserId = req.body.userId || userId;
      const data = await AttendanceService.markCheckOut(targetUserId, attendanceId, checkOutTime, options);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const targetUserId = req.query.userId as string || userId;
      const month = parseInt(req.query.month as string) || new Date().getMonth() + 1;
      const year = parseInt(req.query.year as string) || new Date().getFullYear();
      const data = await AttendanceService.getAttendanceSummary(targetUserId, month, year);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const data = await AttendanceService.updateAttendanceStatus(id as string, status as string, remarks as string);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

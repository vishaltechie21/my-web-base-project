import {Request,Response} from 'express';
import { LeaveService } from '../services/leaveService.js';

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

export class LeaveController {
  /**
   * Get leave types
   * GET /api/leaves/types
   */
  static async getLeaveTypes(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizationId = req.query.organizationId as string || userId;
      const includeInactive = req.query.includeInactive === 'true';
      const data = await LeaveService.getLeaveTypes(organizationId, includeInactive);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create leave type
   * POST /api/leaves/types
   */
  static async createLeaveType(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { organizationId: reqOrgId, ...leaveTypeData } = req.body;
      const organizationId = reqOrgId || userId;
      const data = await LeaveService.createLeaveType(organizationId, leaveTypeData);
      res.status(201).json({ success: true, data });
    } catch (error) {
      console.error("DEBUG Leave error:", error);
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        res.status(409).json({ success: false, error: 'A leave type with this name already exists in your organization' });
        return;
      }
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create leave request
   * POST /api/leaves/request
   */
  static async requestLeave(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const targetUserId = req.body.user_id || userId;
      const data = await LeaveService.requestLeave(targetUserId, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Cancel leave request
   * POST /api/leaves/cancel/:id
   */
  static async cancelLeave(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'Request ID is required' });
        return;
      }
      const data = await LeaveService.cancelLeave(id, userId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get requests
   * GET /api/leaves/requests
   */
  static async getLeaveRequests(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const filters: any = {
        status: req.query.status as any,
        startDate: req.query.startDate as string,
        endDate: req.query.endDate as string,
        userIds: req.query.userIds as string[],
        userId: req.query.userId as string
      };

      if (userRole === 'agent') {
        filters.userId = userId;
      } else if (userRole === 'manager') {
        filters.managerId = userId;
      } else if (userRole === 'hr') {
        filters.hrManagerId = userId;
      } else {
        filters.organizationId = (req.query.organizationId as string) || userId;
      }

      const data = await LeaveService.getLeaveRequests(filters);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Approve/Reject
   * POST /api/leaves/approve
   */
  static async approveLeave(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || (userRole !== 'organization' && userRole !== 'manager' && userRole !== 'hr' && userRole !== 'administrator')) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { requestId } = req.body;
      const data = await LeaveService.approveLeave(requestId, userId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Reject
   * POST /api/leaves/reject
   */
  static async rejectLeave(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || (userRole !== 'organization' && userRole !== 'manager' && userRole !== 'hr' && userRole !== 'administrator')) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { requestId, reason } = req.body;
      const data = await LeaveService.rejectLeave(requestId, userId, reason);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get balance
   * GET /api/leaves/balance
   */
  static async getLeaveBalance(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const targetUserId = req.query.userId as string || userId;
      const year = parseInt(req.query.year as string) || new Date().getFullYear();
      const data = await LeaveService.getLeaveBalances(targetUserId, year);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get calendar
   * GET /api/leaves/calendar
   */
  static async getLeaveCalendar(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizationId = (req.query.organizationId as string) || userId;
      const month = parseInt(req.query.month as string) || new Date().getMonth() + 1;
      const year = parseInt(req.query.year as string) || new Date().getFullYear();
      const data = await LeaveService.getLeaveCalendar(organizationId, month, year);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Update leave type
   * PUT /api/leaves/types/:id
   */
  static async updateLeaveType(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'ID is required' });
        return;
      }
      const data = await LeaveService.updateLeaveType(id, req.body);
      res.json({ success: true, data });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        res.status(409).json({ success: false, error: 'A leave type with this name already exists in your organization' });
        return;
      }
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Deactivate leave type
   * DELETE /api/leaves/types/:id
   */
  static async deactivateLeaveType(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'ID is required' });
        return;
      }
      const result = await LeaveService.deactivateLeaveType(id);
      if (result === 'deleted') {
        res.json({ success: true, message: 'Leave type deleted permanently' });
      } else {
        res.json({ success: true, message: 'Leave type has associated requests and was deactivated instead' });
      }
    } catch (error) {
      console.error("DEBUG deactivateLeaveType error:", error);
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Initialize balances
   * POST /api/leaves/balances/initialize
   */
  static async initializeBalances(req: Request, res: Response): Promise<void> {
    try {
      const { userId: requesterId, userRole } = getRequestContext(req);
      const { userId, organizationId, year } = req.body;
      
      if (userRole === 'agent' && requesterId !== userId) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const data = await LeaveService.initializeLeaveBalances(userId, organizationId, year);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Override balance
   * POST /api/leaves/balances/override
   */
  static async overrideBalance(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { userId, leaveTypeId, year, ...data } = req.body;
      const result = await LeaveService.overrideLeaveBalance(userId, leaveTypeId, year, data);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get holidays
   * GET /api/leaves/holidays
   */
  static async getHolidays(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizationId = (req.query.organizationId as string) || userId!;
      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;
      const data = await LeaveService.getHolidays(organizationId, startDate, endDate);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create holiday
   * POST /api/leaves/holidays
   */
  static async createHoliday(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr')) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { organizationId: reqOrgId, ...holidayData } = req.body;
      const organizationId = reqOrgId || userId;
      const data = await LeaveService.createHoliday(organizationId, userId, holidayData);
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Update holiday
   * PUT /api/leaves/holidays/:id
   */
  static async updateHoliday(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'ID is required' });
        return;
      }
      const data = await LeaveService.updateHoliday(id, req.body);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Delete holiday
   * DELETE /api/leaves/holidays/:id
   */
  static async deleteHoliday(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'ID is required' });
        return;
      }
      await LeaveService.deleteHoliday(id);
      res.json({ success: true, message: 'Holiday deleted' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

import type { LeaveRequestStatus } from '../types/hrms.js';
import type { Request, Response } from 'express';
import { LeaveService } from '../services/leaveService.js';
import type { CustomRequest } from '../middleware/auth.js';
import { requireAuthContext } from '../authorization/controllerAuthorization.js';
import {
  assertManagesStaff,
  companyOf,
  companyOfPerson,
  companyToWrite,
  findStaff,
  LEAVE_PERMISSIONS,
  personToWriteFor,
} from '../authorization/hrmsCompany.js';
import {
  canInitializeLeaveBalanceForUser,
  resolveLeaveRequestFilters,
} from '../authorization/hrmsScopeAuthorization.js';
import { assertPersonalHrmsSelfAccess } from '../authorization/hrmsTeamOnly.js';
import { ServiceError } from '../utils/serviceHelpers.js';
import { sendError } from '../utils/sendError.js';

function getRequestContext(req: Request): { userId: string | null; userRole: string | null } {
  const typed = req as CustomRequest;
  return {
    userId: typed.userId ?? null,
    userRole: typed.userRole ?? null,
  };
}

/** Changing leave types, holidays and balances is for those who look after staff. */
const assertManagesLeave = (req: Request) => assertManagesStaff(req as CustomRequest, LEAVE_PERMISSIONS);

/** Your own leave is decided by somebody else. Only the owner of the company has nobody above. */
async function assertMayDecide(req: Request, personId: string): Promise<void> {
  const { userId, userRole } = req as CustomRequest;
  if (personId === userId && userRole !== 'organization' && userRole !== 'administrator') {
    throw new ServiceError('You cannot decide your own leave request', 403);
  }
  await personToWriteFor(req as CustomRequest, personId, LEAVE_PERMISSIONS);
}

export class LeaveController {
  /**
   * Get leave types
   * GET /api/leaves/types
   */
  static async getLeaveTypes(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizationId = companyOf(req as CustomRequest, req.query.organizationId) ?? userId;
      const includeInactive = req.query.includeInactive === 'true';
      const data = await LeaveService.getLeaveTypes(organizationId, includeInactive);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Create leave type — route: authz.hrms.leavesApprove
   * POST /api/leaves/types
   */
  static async createLeaveType(req: Request, res: Response): Promise<void> {
    try {
      await assertManagesLeave(req);
      const { organizationId: requested, ...leaveTypeData } = req.body;
      const organizationId = companyToWrite(req as CustomRequest, requested);
      const data = await LeaveService.createLeaveType(organizationId, leaveTypeData);
      res.status(201).json({ success: true, data });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        res.status(409).json({ success: false, error: 'A leave type with this name already exists in your organization' });
        return;
      }
      sendError(res, error);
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
      const targetUserId = await personToWriteFor(req as CustomRequest, req.body.user_id, LEAVE_PERMISSIONS);
      const personalAccess = await assertPersonalHrmsSelfAccess(targetUserId, userId);
      if (!personalAccess.allowed) {
        res.status(403).json({ success: false, error: personalAccess.message });
        return;
      }
      const data = await LeaveService.requestLeave(targetUserId, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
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
      const request = await LeaveService.findRequest(id);
      if (request.user_id !== userId) await assertMayDecide(req, request.user_id);
      const data = await LeaveService.cancelLeave(request);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Get requests — scoped by permission/role via resolveLeaveRequestFilters
   * GET /api/leaves/requests
   */
  static async getLeaveRequests(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await requireAuthContext(req as CustomRequest);
      if (req.query.userId && req.query.userId !== ctx.userId) await findStaff(req as CustomRequest, req.query.userId);
      const filters = await resolveLeaveRequestFilters(ctx, {
        status: req.query.status as LeaveRequestStatus | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
        userIds: req.query.userIds as string[] | undefined,
        userId: req.query.userId as string | undefined,
        organizationId: companyOf(req as CustomRequest, req.query.organizationId) ?? undefined,
      });
      const data = await LeaveService.getLeaveRequests(filters);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Approve — route: authz.hrms.leavesApprove
   * POST /api/leaves/approve
   */
  static async approveLeave(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const request = await LeaveService.findRequest(req.body.requestId);
      await assertMayDecide(req, request.user_id);
      const data = await LeaveService.approveLeave(request, userId);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Reject — route: authz.hrms.leavesApprove
   * POST /api/leaves/reject
   */
  static async rejectLeave(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const request = await LeaveService.findRequest(req.body.requestId);
      await assertMayDecide(req, request.user_id);
      const data = await LeaveService.rejectLeave(request, userId, req.body.reason);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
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
      const targetUserId = (await findStaff(req as CustomRequest, req.query.userId || userId)).id;
      const year = parseInt(req.query.year as string, 10) || new Date().getFullYear();
      const data = await LeaveService.getLeaveBalances(targetUserId, year);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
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
      const organizationId = companyOf(req as CustomRequest, req.query.organizationId) ?? userId;
      const month = parseInt(req.query.month as string, 10) || new Date().getMonth() + 1;
      const year = parseInt(req.query.year as string, 10) || new Date().getFullYear();
      const data = await LeaveService.getLeaveCalendar(organizationId, month, year);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Update leave type — route: authz.hrms.leavesApprove
   * PUT /api/leaves/types/:id
   */
  static async updateLeaveType(req: Request, res: Response): Promise<void> {
    try {
      await assertManagesLeave(req);
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'ID is required' });
        return;
      }
      const data = await LeaveService.updateLeaveType(companyOf(req as CustomRequest), id, req.body);
      res.json({ success: true, data });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        res.status(409).json({ success: false, error: 'A leave type with this name already exists in your organization' });
        return;
      }
      sendError(res, error);
    }
  }

  /**
   * Deactivate leave type — route: authz.hrms.leavesApprove
   * DELETE /api/leaves/types/:id
   */
  static async deactivateLeaveType(req: Request, res: Response): Promise<void> {
    try {
      await assertManagesLeave(req);
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'ID is required' });
        return;
      }
      const result = await LeaveService.deactivateLeaveType(companyOf(req as CustomRequest), id);
      if (result === 'deleted') {
        res.json({ success: true, message: 'Leave type deleted permanently' });
      } else {
        res.json({ success: true, message: 'Leave type has associated requests and was deactivated instead' });
      }
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Initialize balances — route: authz.hrms.leavesApprove (self-init allowed)
   * POST /api/leaves/balances/initialize
   */
  static async initializeBalances(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await requireAuthContext(req as CustomRequest);
      const { userId, year } = req.body;

      const allowed = await canInitializeLeaveBalanceForUser(ctx, userId);
      if (!allowed) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const person = await findStaff(req as CustomRequest, userId);
      const data = await LeaveService.initializeLeaveBalances(person.id, companyOfPerson(person), year);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Override balance — route: authz.hrms.leavesApprove
   * POST /api/leaves/balances/override
   */
  static async overrideBalance(req: Request, res: Response): Promise<void> {
    try {
      await assertManagesLeave(req);
      const { userId, leaveTypeId, year, ...data } = req.body;
      const person = await findStaff(req as CustomRequest, userId);
      const result = await LeaveService.overrideLeaveBalance(person.id, leaveTypeId, year, data);
      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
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
      const organizationId = companyOf(req as CustomRequest, req.query.organizationId) ?? userId;
      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;
      const data = await LeaveService.getHolidays(organizationId, startDate, endDate);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Create holiday — route: authz.hrms.leavesApprove
   * POST /api/leaves/holidays
   */
  static async createHoliday(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertManagesLeave(req);
      const { organizationId: requested, ...holidayData } = req.body;
      const organizationId = companyToWrite(req as CustomRequest, requested);
      const data = await LeaveService.createHoliday(organizationId, userId, holidayData);
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Update holiday — route: authz.hrms.leavesApprove
   * PUT /api/leaves/holidays/:id
   */
  static async updateHoliday(req: Request, res: Response): Promise<void> {
    try {
      await assertManagesLeave(req);
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'ID is required' });
        return;
      }
      const data = await LeaveService.updateHoliday(companyOf(req as CustomRequest), id, req.body);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Delete holiday — route: authz.hrms.leavesApprove
   * DELETE /api/leaves/holidays/:id
   */
  static async deleteHoliday(req: Request, res: Response): Promise<void> {
    try {
      await assertManagesLeave(req);
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'ID is required' });
        return;
      }
      await LeaveService.deleteHoliday(companyOf(req as CustomRequest), id);
      res.json({ success: true, message: 'Holiday deleted' });
    } catch (error) {
      sendError(res, error);
    }
  }
}

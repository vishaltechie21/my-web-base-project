import { Request, Response } from 'express';
import { HrService } from '../services/hrService.js';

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

interface CreateHrRequest {
  name: string;
  email: string;
  password?: string;
  permissions?: string[];
  designation?: string;
}

interface AssignRequest {
  employeeId: string;
  hrId: string;
}

interface LeaveStatusRequest {
  status: 'approved' | 'rejected';
  reason?: string;
}

export class HrController {
  static async createHrUser(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId: orgId } = getRequestContext(req);
      if (role !== 'organization' || !orgId) {
        res.status(403).json({ success: false, error: 'Only organizations can create HR users' });
        return;
      }

      const { name, email, password, permissions, designation }: CreateHrRequest = req.body ?? {};
      const result = await HrService.createHrUser(
        orgId,
        name,
        email,
        password,
        permissions,
        designation
      );

      res.status(201).json({
        success: true,
        hr: result.hr,
        tempPassword: result.tempPassword,
        message: 'HR user created successfully',
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create HR user',
      });
    }
  }

  static async updateHrPermissions(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId: orgId } = getRequestContext(req);
      if (role !== 'organization' || !orgId) {
        res.status(403).json({ success: false, error: 'Only organizations can update HR permissions' });
        return;
      }

      const hrId = req.params.hrId;
      const { permissions }: { permissions?: string[] } = req.body ?? {};

      if (!hrId) {
        res.status(400).json({ success: false, error: 'HR ID is required' });
        return;
      }

      const result = await HrService.updateHrPermissions(orgId, hrId, permissions || []);

      res.json({
        success: true,
        hr: result,
        message: 'HR permissions updated successfully',
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update HR permissions',
      });
    }
  }

  static async getHrUsers(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId } = getRequestContext(req);
      const customReq = req as unknown as { organizationId?: string };
      const orgId = customReq.organizationId || userId;
      if (!orgId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }

      if (role !== 'organization' && role !== 'administrator' && role !== 'hr') {
        res.status(403).json({ success: false, error: 'Unauthorized to view HR users' });
        return;
      }

      const users = await HrService.getAllHrUsers(orgId);
      res.json({ success: true, data: users });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load HR users',
      });
    }
  }

  static async assignEmployee(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId: orgId } = getRequestContext(req);
      if (role !== 'organization' || !orgId) {
        res.status(403).json({ success: false, error: 'Only organizations can assign HR managers' });
        return;
      }

      const { employeeId, hrId }: AssignRequest = req.body ?? {};
      if (!employeeId || !hrId) {
        res.status(400).json({ success: false, error: 'employeeId and hrId are required' });
        return;
      }

      await HrService.assignEmployeeToHr(orgId, employeeId, hrId);
      res.json({ success: true, message: 'Employee assigned successfully' });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to assign employee',
      });
    }
  }

  static async unassignEmployee(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId: orgId } = getRequestContext(req);
      if (role !== 'organization' || !orgId) {
        res.status(403).json({ success: false, error: 'Only organizations can remove HR assignments' });
        return;
      }

      const { employeeId }: { employeeId: string } = req.body ?? {};
      if (!employeeId) {
        res.status(400).json({ success: false, error: 'employeeId is required' });
        return;
      }

      await HrService.removeEmployeeFromHr(orgId, employeeId);
      res.json({ success: true, message: 'HR assignment removed' });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to remove HR assignment',
      });
    }
  }

  static async getHrEmployees(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId: requesterId } = getRequestContext(req);

      if (!role || !requesterId) {
        res.status(403).json({ success: false, error: 'Unauthorized' });
        return;
      }

      let targetHrId: string | null = null;
      let organizationId: string | undefined;

      if (role === 'hr') {
        targetHrId = requesterId;
      } else if (role === 'organization') {
        const queryHrId = (req.query.hrId as string | undefined)?.trim();
        if (!queryHrId) {
          res.status(400).json({ success: false, error: 'hrId query parameter is required' });
          return;
        }
        targetHrId = queryHrId;
        organizationId = requesterId;
      } else {
        res.status(403).json({ success: false, error: 'Unauthorized role' });
        return;
      }

      const employees = await HrService.getHrEmployees(targetHrId as string, organizationId);
      res.json({ success: true, data: employees });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load employees',
      });
    }
  }

  static async getHrLeaves(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId: hrId } = getRequestContext(req);

      if (role !== 'hr' || !hrId) {
        res.status(403).json({ success: false, error: 'Only HR users can view assigned leave requests' });
        return;
      }

      const leaves = await HrService.getLeaveRequestsForHr(hrId);
      res.json({ success: true, data: leaves });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load leave requests',
      });
    }
  }

  static async updateLeaveStatus(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId: hrId } = getRequestContext(req);

      if (role !== 'hr' || !hrId) {
        res.status(403).json({ success: false, error: 'Only HR users can update leave status' });
        return;
      }

      const { status, reason }: LeaveStatusRequest = req.body ?? {};
      const { leaveRequestId } = req.params;

      if (!leaveRequestId || (status !== 'approved' && status !== 'rejected')) {
        res.status(400).json({ success: false, error: 'Invalid status update payload' });
        return;
      }

      await HrService.updateLeaveRequestStatus(hrId, leaveRequestId, status, reason);
      res.json({ success: true, message: `Leave request ${status}` });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update leave request',
      });
    }
  }

  static async getHrAttendance(req: Request, res: Response): Promise<void> {
    try {
      const { userRole: role, userId: hrId } = getRequestContext(req);

      if (role !== 'hr' || !hrId) {
        res.status(403).json({ success: false, error: 'Only HR users can view attendance' });
        return;
      }

      const startDate = (req.query.startDate as string | undefined)?.trim();
      const endDate = (req.query.endDate as string | undefined)?.trim();

      const records = await HrService.getAttendanceForHr(hrId, { startDate: startDate as string, endDate: endDate as string });
      res.json({ success: true, data: records });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load attendance',
      });
    }
  }
}


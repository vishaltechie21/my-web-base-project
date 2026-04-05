import type { Request, Response } from 'express';
  
import { HrmsDashboardService } from '../services/hrmsDashboardService.js';
  
import type { CustomRequest } from '../middleware/auth.js';
import { HrmsDashboardService } from '../services/hrmsDashboardService.js';
import { HrmsDashboardExtrasService } from '../services/hrmsDashboardExtrasService.js';
 

type AuthenticatedRequest = Request & {
  userId?: string | null;
  userRole?: string | null;
};

function getRequestContext(req: Request): { userId: string | null; userRole: string | null } {
  const typed = req as AuthenticatedRequest;
  return {
    userId: typed.userId ?? null,
    userRole: typed.userRole ?? null,
  };
}

  
  
function getOrganizationHeader(req: Request): string | undefined {
  const fromReq = (req as CustomRequest).organizationId;
  const raw = fromReq ?? (req.headers['x-organization-id'] as string | undefined);
  const trimmed = raw?.trim();
  return trimmed || undefined;
}

const WIDGET_ROLES = new Set(['organization', 'administrator', 'hr', 'other', 'manager']);
const BIRTHDAY_ROLES = new Set(['organization', 'administrator', 'hr', 'other', 'manager', 'agent']);
const WORKSPACE_ROLES = new Set(['organization', 'administrator', 'hr', 'other', 'manager', 'agent']);

 
export class HrmsDashboardController {
  static async getOrganizationDashboard(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);

      // Allow both organization and administrator roles
      if ((userRole !== 'organization' && userRole !== 'administrator') || !userId) {
        res.status(403).json({ success: false, error: 'Only organization and administrator accounts can access this dashboard' });
        return;
      }

      // For administrators, check if X-Organization-Id header is present (selected organization)
      // For organization users, use their own ID
      const organizationId = userRole === 'administrator' 
        ? (req.headers['x-organization-id'] as string | undefined) || userId
        : userId;

      const data = await HrmsDashboardService.getOrganizationDashboard(organizationId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load organization dashboard',
      });
    }
  }

  static async getHrDashboard(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);

      // Allow both 'hr' and 'other' roles to access HR dashboard
      if ((userRole !== 'hr' && userRole !== 'other') || !userId) {
        res.status(403).json({ success: false, error: 'Only HR and Other role accounts can access this dashboard' });
        return;
      }

      const data = await HrmsDashboardService.getHrDashboard(userId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load HR dashboard',
      });
    }
  }

  static async getManagerDashboard(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);

      if (userRole !== 'manager' || !userId) {
        res.status(403).json({ success: false, error: 'Only manager accounts can access this dashboard' });
        return;
      }

      const data = await HrmsDashboardService.getManagerDashboard(userId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load manager dashboard',
      });
    }
  }

  static async getAgentDashboard(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);

      if (userRole !== 'agent' || !userId) {
        res.status(403).json({ success: false, error: 'Only agent accounts can access this dashboard' });
        return;
      }

      const data = await HrmsDashboardService.getAgentDashboard(userId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load agent dashboard',
      });
    }
  }
  
}


  

  static async getUpcomingBirthdays(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || !userRole || !BIRTHDAY_ROLES.has(userRole)) {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }
      const data = await HrmsDashboardExtrasService.getUpcomingBirthdays(userId, userRole, getOrganizationHeader(req), {
        ...(req.query.days ? { days: String(req.query.days) } : {}),
        ...(req.query.organizationId ? { organizationId: String(req.query.organizationId) } : {}),
        ...(req.query.userIds ? { userIds: String(req.query.userIds) } : {}),
      });
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load birthdays',
      });
    }
  }

  static async getEmployeePerformance(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || !userRole || !WIDGET_ROLES.has(userRole)) {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }
      const data = await HrmsDashboardExtrasService.getEmployeePerformanceSummary(userId, getOrganizationHeader(req), {
        ...(req.query.organizationId ? { organizationId: String(req.query.organizationId) } : {}),
        ...(req.query.userIds ? { userIds: String(req.query.userIds) } : {}),
      });
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load performance summary',
      });
    }
  }

  static async getAttendanceSummaryWidget(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || !userRole || !WIDGET_ROLES.has(userRole)) {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }
      const data = await HrmsDashboardExtrasService.getAttendanceSummary(userId, getOrganizationHeader(req), {
        ...(req.query.organizationId ? { organizationId: String(req.query.organizationId) } : {}),
        ...(req.query.userIds ? { userIds: String(req.query.userIds) } : {}),
      });
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load attendance summary',
      });
    }
  }

  static async getHrAssignedEmployees(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || !userRole || (userRole !== 'hr' && userRole !== 'other')) {
        res.status(403).json({ success: false, error: 'Only HR accounts can access this resource' });
        return;
      }
      const ids = await HrmsDashboardExtrasService.getHrAssignedEmployeeIds(userId);
      res.json({ success: true, data: { ids } });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load assigned employees',
      });
    }
  }

  static async getManagerTeam(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || userRole !== 'manager') {
        res.status(403).json({ success: false, error: 'Only manager accounts can access this resource' });
        return;
      }
      const team = await HrmsDashboardExtrasService.getManagerTeamMembers(userId);
      res.json({ success: true, data: { team } });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load team',
      });
    }
  }

  static async getWorkspaceSummary(req: Request, res: Response): Promise<void> {
    try {
      const { userRole, userId } = getRequestContext(req);
      if (!userId || !userRole || !WORKSPACE_ROLES.has(userRole)) {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }
      const month = parseInt(String(req.query.month || ''), 10) || new Date().getMonth() + 1;
      const year = parseInt(String(req.query.year || ''), 10) || new Date().getFullYear();
      const data = await HrmsDashboardExtrasService.getWorkspaceSummary(userId, userRole, month, year);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load workspace summary',
      });
    }
  }
}

 

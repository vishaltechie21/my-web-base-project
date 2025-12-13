import type { Request, Response } from 'express';
import { HrmsDashboardService } from '../services/hrmsDashboardService.js';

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



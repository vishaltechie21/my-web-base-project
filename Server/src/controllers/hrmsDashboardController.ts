import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { HrmsDashboardService } from '../services/hrmsDashboardService.js';
import { HrmsDashboardExtrasService } from '../services/hrmsDashboardExtrasService.js';
import { getRequestAuthContext } from '../authorization/requestAuthContext.js';
import {
  assertAgentDashboardAccess,
  assertHrDashboardAccess,
  assertHrmsWidgetAccess,
  assertManagerDashboardAccess,
  assertOrgDashboardAccess,
  hasHrmsEmployeeAccess,
  hasTeamDirectoryAccess,
} from '../authorization/scopeAuthorization.js';
import { handleControllerAuthError } from '../authorization/controllerAuthorization.js';

function getOrganizationHeader(req: Request): string | undefined {
  const fromReq = (req as CustomRequest).organizationId;
  const raw = fromReq ?? (req.headers['x-organization-id'] as string | undefined);
  const trimmed = raw?.trim();
  return trimmed || undefined;
}

export class HrmsDashboardController {
  static async getOrganizationDashboard(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertOrgDashboardAccess(ctx);

      const organizationId = ctx.legacyRole === 'administrator'
        ? (req.headers['x-organization-id'] as string | undefined) || ctx.userId
        : ctx.userId;

      const data = await HrmsDashboardService.getOrganizationDashboard(organizationId);
      res.json({ success: true, data });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getHrDashboard(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertHrDashboardAccess(ctx);

      const data = await HrmsDashboardService.getHrDashboard(ctx.userId);
      res.json({ success: true, data });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getManagerDashboard(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertManagerDashboardAccess(ctx);

      const data = await HrmsDashboardService.getManagerDashboard(ctx.userId);
      res.json({ success: true, data });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getAgentDashboard(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertAgentDashboardAccess(ctx);

      const data = await HrmsDashboardService.getAgentDashboard(ctx.userId);
      res.json({ success: true, data });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getUpcomingBirthdays(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertHrmsWidgetAccess(ctx);

      const data = await HrmsDashboardExtrasService.getUpcomingBirthdays(
        ctx.userId,
        ctx.legacyRole,
        getOrganizationHeader(req),
        {
          ...(req.query.days ? { days: String(req.query.days) } : {}),
          ...(req.query.organizationId ? { organizationId: String(req.query.organizationId) } : {}),
          ...(req.query.userIds ? { userIds: String(req.query.userIds) } : {}),
        }
      );
      res.json({ success: true, data });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getEmployeePerformance(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertHrmsWidgetAccess(ctx);

      const data = await HrmsDashboardExtrasService.getEmployeePerformanceSummary(
        ctx.userId,
        getOrganizationHeader(req),
        {
          ...(req.query.organizationId ? { organizationId: String(req.query.organizationId) } : {}),
          ...(req.query.userIds ? { userIds: String(req.query.userIds) } : {}),
        }
      );
      res.json({ success: true, data });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getAttendanceSummaryWidget(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertHrmsWidgetAccess(ctx);

      const data = await HrmsDashboardExtrasService.getAttendanceSummary(
        ctx.userId,
        getOrganizationHeader(req),
        {
          ...(req.query.organizationId ? { organizationId: String(req.query.organizationId) } : {}),
          ...(req.query.userIds ? { userIds: String(req.query.userIds) } : {}),
        }
      );
      res.json({ success: true, data });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getHrAssignedEmployees(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const allowed = await hasHrmsEmployeeAccess(ctx);
      if (!allowed) {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const ids = await HrmsDashboardExtrasService.getHrAssignedEmployeeIds(ctx.userId);
      res.json({ success: true, data: { ids } });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getManagerTeam(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const allowed = await hasTeamDirectoryAccess(ctx);
      if (!allowed) {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const team = await HrmsDashboardExtrasService.getManagerTeamMembers(ctx.userId);
      res.json({ success: true, data: { team } });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }

  static async getWorkspaceSummary(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await assertHrmsWidgetAccess(ctx);

      const month = parseInt(String(req.query.month || ''), 10) || new Date().getMonth() + 1;
      const year = parseInt(String(req.query.year || ''), 10) || new Date().getFullYear();
      const data = await HrmsDashboardExtrasService.getWorkspaceSummary(
        ctx.userId,
        ctx.legacyRole,
        month,
        year
      );
      res.json({ success: true, data });
    } catch (error) {
      handleControllerAuthError(res, error);
    }
  }
}

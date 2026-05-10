import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { supabase } from '../config/database.js';
import { CrmDashboardService, type DashboardActor } from '../services/crmDashboardService.js';
import { buildCrmDashboardSupplements } from '../services/crmDashboardSupplements.js';

async function resolveActor(req: Request): Promise<{ actor: DashboardActor } | { error: string; status: number }> {
  const typed = req as CustomRequest;
  const userId = typed.userId;
  if (!userId) {
    return { error: 'Authentication required', status: 401 };
  }

  const { data: userRow, error } = await supabase
    .from('users')
    .select('id, role, organization_id, permissions')
    .eq('id', userId)
    .maybeSingle();

  if (error || !userRow) {
    return { error: 'User not found', status: 404 };
  }

  const headerRole = typed.userRole;
  if (headerRole && headerRole !== userRow.role) {
    return { error: 'Session role does not match user record', status: 403 };
  }

  return {
    actor: {
      id: userRow.id as string,
      role: userRow.role as string,
      organization_id: userRow.organization_id as string,
      permissions: userRow.permissions as string[],
    },
  };
}

function parseIntParam(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) ? n : undefined;
}

export class CrmDashboardController {
  /** Full CRM dashboard payload + role-specific supplements (manager team, agent counts). */
  static async getDashboard(req: Request, res: Response): Promise<void> {
    try {
      const resolved = await resolveActor(req);
      if ('error' in resolved) {
        res.status(resolved.status).json({ success: false, error: resolved.error });
        return;
      }

      const service = new CrmDashboardService(resolved.actor);
      const [dashboard, supplements] = await Promise.all([
        service.getDashboardData(),
        buildCrmDashboardSupplements(resolved.actor),
      ]);

      res.json({
        success: true,
        data: {
          ...dashboard,
          ...supplements,
        },
      });
    } catch (error) {
      console.error('CrmDashboardController.getDashboard:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load CRM dashboard',
      });
    }
  }

  static async getSystemAnalytics(req: Request, res: Response): Promise<void> {
    try {
      const resolved = await resolveActor(req);
      if ('error' in resolved) {
        res.status(resolved.status).json({ success: false, error: resolved.error });
        return;
      }

      const startYear = parseIntParam(req.query.startYear);
      const startMonth = parseIntParam(req.query.startMonth);
      const endYear = parseIntParam(req.query.endYear);
      const endMonth = parseIntParam(req.query.endMonth);

      const service = new CrmDashboardService(resolved.actor);
      const data = await service.getSystemAnalyticsWithDateRange(startYear, startMonth, endYear, endMonth);
      res.json({ success: true, data: data ?? null });
    } catch (error) {
      console.error('CrmDashboardController.getSystemAnalytics:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load system analytics',
      });
    }
  }

  static async getPipelineAnalytics(req: Request, res: Response): Promise<void> {
    try {
      const resolved = await resolveActor(req);
      if ('error' in resolved) {
        res.status(resolved.status).json({ success: false, error: resolved.error });
        return;
      }

      const startYear = parseIntParam(req.query.startYear);
      const startMonth = parseIntParam(req.query.startMonth);
      const endYear = parseIntParam(req.query.endYear);
      const endMonth = parseIntParam(req.query.endMonth);

      const service = new CrmDashboardService(resolved.actor);
      const data = await service.getPipelineAnalyticsWithDateRange(startYear, startMonth, endYear, endMonth);
      res.json({ success: true, data: data ?? null });
    } catch (error) {
      console.error('CrmDashboardController.getPipelineAnalytics:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load pipeline analytics',
      });
    }
  }
}

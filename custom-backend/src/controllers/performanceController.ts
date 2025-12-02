import type { Request, Response } from 'express';
import { TaskKpiService } from '../services/taskKpiService.js';

type PeriodType = 'daily' | 'weekly' | 'monthly';

type AuthenticatedRequest = Request & {
  userId?: string | null;
  userRole?: string | null;
};

function getContext(req: Request): { userId: string | null; userRole: string | null } {
  const typed = req as AuthenticatedRequest;
  return {
    userId: typed.userId ?? null,
    userRole: typed.userRole ?? null,
  };
}

function getPeriodType(req: Request): PeriodType {
  const value = (req.query.period as string | undefined) ?? 'monthly';
  if (value === 'daily' || value === 'weekly' || value === 'monthly') {
    return value;
  }
  return 'monthly';
}

export class PerformanceController {
  static async getMyPerformance(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (!['agent', 'manager', 'hr', 'organization', 'other'].includes(userRole)) {
        res.status(403).json({ success: false, error: 'Role not allowed for performance view' });
        return;
      }

      const periodType = getPeriodType(req);
      const kpi = await TaskKpiService.calculateEmployeeKpi(userId, periodType);

      res.json({ success: true, data: kpi });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load performance',
      });
    }
  }

  static async getTeamPerformance(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getContext(req);
      if (!userId || userRole !== 'manager') {
        res.status(403).json({ success: false, error: 'Only managers can view team performance' });
        return;
      }

      const periodType = getPeriodType(req);
      const data = await TaskKpiService.getTeamKpi(userId, periodType);

      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load team performance',
      });
    }
  }

  static async getHrPerformance(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getContext(req);
      if (!userId || userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Only HR can view assigned employees KPI' });
        return;
      }

      const periodType = getPeriodType(req);
      const data = await TaskKpiService.getHrKpi(userId, periodType);

      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load HR performance data',
      });
    }
  }

  static async getOrganizationPerformance(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getContext(req);
      if (!userId || userRole !== 'organization') {
        res.status(403).json({ success: false, error: 'Only organization accounts can view company KPI' });
        return;
      }

      const periodType = getPeriodType(req);
      const kpiData = await TaskKpiService.getOrganizationKpi(userId, periodType);

      const { supabase } = await import('../config/database.js');
      const userIds = kpiData.map((k) => k.user_id);
      
      if (userIds.length === 0) {
        res.json({ success: true, data: [] });
        return;
      }

      const { data: users, error: userError } = await supabase
        .from('users')
        .select('id, name, email, role, hr_manager_id, reporting_manager_id')
        .in('id', userIds);

      if (userError) {
        throw new Error(userError.message || 'Failed to load user details');
      }

      const userMap = new Map((users ?? []).map((u) => [u.id, u]));
      const data = kpiData.map((kpi) => ({
        ...kpi,
        user_name: userMap.get(kpi.user_id)?.name || 'Unknown',
        user_email: userMap.get(kpi.user_id)?.email || null,
        user_role: userMap.get(kpi.user_id)?.role || null,
        hr_manager_id: userMap.get(kpi.user_id)?.hr_manager_id || null,
        reporting_manager_id: userMap.get(kpi.user_id)?.reporting_manager_id || null,
      }));

      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load organization performance data',
      });
    }
  }

  static async recalculate(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getContext(req);
      if (!userRole || !['hr', 'organization'].includes(userRole)) {
        res.status(403).json({ success: false, error: 'Only HR or Organization can trigger recalculation' });
        return;
      }

      const periodType = getPeriodType(req);
      const results = await TaskKpiService.calculateAllEmployeesKpi(periodType);

      res.json({ success: true, data: results });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to recalculate performance',
      });
    }
  }
}



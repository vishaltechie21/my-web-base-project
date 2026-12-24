import { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { HospitalDashboardService } from '../services/hospitalDashboardService.js';

export class HospitalDashboardController {
  /**
   * GET /api/hospital/dashboard/stats
   *
   * Tenant rule: an administrator may target any organization via
   * ?organizationId=; everyone else is pinned to their own. The org id is
   * never taken from the request body.
   */
  static async getStats(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const userId = typed.userId;
      const userRole = typed.userRole;

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const requestedOrgId =
        typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;

      const organizationId =
        userRole === 'administrator' && requestedOrgId
          ? requestedOrgId
          : typed.organizationId || userId;

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization could not be resolved' });
        return;
      }

      const stats = await HospitalDashboardService.getStats(organizationId);
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('❌ Hospital dashboard stats failed:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load dashboard stats',
      });
    }
  }
}

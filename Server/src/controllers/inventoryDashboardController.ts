import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { supabase } from '../config/database.js';
import { loadAuthContext } from '../authorization/authContextLoader.js';
import {
  InventoryDashboardBackendService,
  type InventoryDashboardActor,
} from '../services/inventoryDashboardBackendService.js';

async function resolveInventoryActor(
  req: Request
): Promise<{ actor: InventoryDashboardActor } | { error: string; status: number }> {
  const typed = req as CustomRequest;
  const userId = typed.userId;
  if (!userId) {
    return { error: 'Authentication required', status: 401 };
  }

  const { data: userRow, error } = await supabase
    .from('users')
    .select('id, role, organization_id')
    .eq('id', userId)
    .maybeSingle();

  if (error || !userRow) {
    return { error: 'User not found', status: 404 };
  }

  const role = userRow.role as string;

  const headerRole = typed.userRole;
  if (headerRole && headerRole !== role) {
    return { error: 'Session role does not match user record', status: 403 };
  }

  const authContext =
    typed.authContext ??
    (await loadAuthContext(
      userRow.id as string,
      role,
      (userRow.organization_id as string | null) ?? typed.organizationId ?? null
    ));

  return {
    actor: {
      id: userRow.id as string,
      role,
      organization_id: (userRow.organization_id as string | null) ?? null,
      permissions: authContext?.permissions ?? [],
    },
  };
}

function parseDays(v: unknown): number {
  if (v === undefined || v === null || v === '') return 30;
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

export class InventoryDashboardController {
  static async getDashboard(req: Request, res: Response): Promise<void> {
    try {
      const resolved = await resolveInventoryActor(req);
      if ('error' in resolved) {
        res.status(resolved.status).json({ success: false, error: resolved.error });
        return;
      }
      const days = parseDays(req.query.days);
      const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
      const service = new InventoryDashboardBackendService(resolved.actor);
      const data = await service.getInventoryDashboardData(days, projectId);
      res.json({ success: true, data });
    } catch (error) {
      console.error('InventoryDashboardController.getDashboard:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load inventory dashboard',
      });
    }
  }

  static async getProjects(req: Request, res: Response): Promise<void> {
    try {
      const resolved = await resolveInventoryActor(req);
      if ('error' in resolved) {
        res.status(resolved.status).json({ success: false, error: resolved.error });
        return;
      }
      const service = new InventoryDashboardBackendService(resolved.actor);
      const data = await service.getProjects();
      res.json({ success: true, data });
    } catch (error) {
      console.error('InventoryDashboardController.getProjects:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load projects',
      });
    }
  }

  static async getStatusUnits(req: Request, res: Response): Promise<void> {
    try {
      const resolved = await resolveInventoryActor(req);
      if ('error' in resolved) {
        res.status(resolved.status).json({ success: false, error: resolved.error });
        return;
      }
      const statusLabel = req.params.statusLabel;
      if (!statusLabel) {
        res.status(400).json({ success: false, error: 'Missing status label' });
        return;
      }
      const daysParam = req.query.days;
      const days =
        daysParam === undefined || daysParam === '' ? undefined : parseInt(String(daysParam), 10);
      const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
      const service = new InventoryDashboardBackendService(resolved.actor);
      const data = await service.getStatusUnits(
        statusLabel,
        Number.isFinite(days) ? days : undefined,
        projectId
      );
      res.json({ success: true, data });
    } catch (error) {
      console.error('InventoryDashboardController.getStatusUnits:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load units',
      });
    }
  }
}

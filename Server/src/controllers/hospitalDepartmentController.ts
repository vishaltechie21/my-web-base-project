import { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import {
  HospitalDepartmentService,
  HospitalDepartmentServiceError,
} from '../services/hospitalDepartmentService.js';

/**
 * HTTP layer for /api/hospital/departments.
 *
 * Tenant scoping: an `administrator` may name an organization explicitly and
 * sees every organization when it does not. Everyone else is pinned to their
 * own organization.
 */

interface RequestScope {
  userId: string;
  /** `null` means "no tenant filter" -- administrator only. */
  organizationId: string | null;
}

function queryString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value)) return queryString(value[0]);
  return undefined;
}

function queryNumber(value: unknown): number | undefined {
  const raw = queryString(value);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function queryBoolean(value: unknown): boolean | undefined {
  const raw = queryString(value)?.toLowerCase();
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return undefined;
}

function requestBody(req: Request): Record<string, unknown> {
  const body: unknown = req.body;
  return body && typeof body === 'object' && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
}

function resolveScope(req: Request): RequestScope | null {
  const typed = req as CustomRequest;
  const userId = typed.userId;
  const userRole = typed.userRole;

  if (!userId || !userRole) return null;

  if (userRole === 'administrator') {
    const requested =
      queryString(req.query['organizationId']) ?? queryString(requestBody(req)['organizationId']);
    return { userId, organizationId: requested ?? null };
  }

  return { userId, organizationId: typed.organizationId || userId };
}

function sendError(res: Response, error: unknown): void {
  if (error instanceof HospitalDepartmentServiceError) {
    res.status(error.statusCode).json({ success: false, error: error.message });
    return;
  }
  console.error('[HospitalDepartmentController] Unexpected error:', error);
  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Internal server error',
  });
}

export class HospitalDepartmentController {
  /** GET /api/hospital/departments */
  static async list(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const result = await HospitalDepartmentService.list(scope.organizationId, {
        page: queryNumber(req.query['page']),
        limit: queryNumber(req.query['limit']),
        search: queryString(req.query['search']),
        isActive: queryBoolean(req.query['is_active']) ?? queryBoolean(req.query['isActive']),
      });

      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/departments/:id */
  static async getById(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Department id is required' });
        return;
      }

      const department = await HospitalDepartmentService.getById(scope.organizationId, id);
      res.json({ success: true, data: department });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/hospital/departments */
  static async create(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      if (!scope.organizationId) {
        res.status(400).json({
          success: false,
          error: 'organizationId is required when creating a department as an administrator',
        });
        return;
      }

      const department = await HospitalDepartmentService.create(
        scope.organizationId,
        requestBody(req)
      );
      res.status(201).json({ success: true, data: department });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** PUT /api/hospital/departments/:id */
  static async update(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Department id is required' });
        return;
      }

      const department = await HospitalDepartmentService.update(
        scope.organizationId,
        id,
        requestBody(req)
      );
      res.json({ success: true, data: department });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** DELETE /api/hospital/departments/:id -- soft delete (is_active = false) */
  static async deactivate(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Department id is required' });
        return;
      }

      const department = await HospitalDepartmentService.deactivate(scope.organizationId, id);
      res.json({ success: true, data: department, message: 'Department deactivated' });
    } catch (error) {
      sendError(res, error);
    }
  }
}

import { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import {
  HospitalLabService,
  HospitalLabServiceError,
  LAB_ORDER_STATUSES,
  isLabOrderStatus,
  resolveLabScope,
} from '../services/hospitalLabService.js';
import type {
  CreateLabOrderInput,
  LabOrderListFilters,
  LabResultInput,
  LabTestListFilters,
} from '../services/hospitalLabService.js';

/**
 * Laboratory for the Hospital Management module: test catalog, orders and
 * per-test results.
 *
 * Identity always comes from the JWT (`CustomRequest`), never from the body.
 * Tenant scoping is resolved once per request: an `administrator` may name an
 * organization explicitly, everyone else is pinned to their own.
 */

interface RequestIdentity {
  userId: string;
  userRole: string;
  organizationId: string | null;
}

function identify(req: Request, res: Response): RequestIdentity | null {
  const typed = req as CustomRequest;

  if (!typed.userId || !typed.userRole) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return null;
  }

  return {
    userId: typed.userId,
    userRole: typed.userRole,
    organizationId: typed.organizationId ?? null,
  };
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value)) return asString(value[0]);
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  const raw = asString(value);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  const raw = asString(value);
  if (raw === undefined) return undefined;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return undefined;
}

function buildTestFilters(query: Request['query']): LabTestListFilters {
  const filters: LabTestListFilters = {};

  const page = asNumber(query.page);
  if (page !== undefined) filters.page = page;

  const limit = asNumber(query.limit);
  if (limit !== undefined) filters.limit = limit;

  const search = asString(query.search);
  if (search !== undefined) filters.search = search;

  const category = asString(query.category);
  if (category !== undefined) filters.category = category;

  const isActive = asBoolean(query.is_active) ?? asBoolean(query.isActive);
  if (isActive !== undefined) filters.isActive = isActive;

  return filters;
}

function buildOrderFilters(query: Request['query']): LabOrderListFilters {
  const filters: LabOrderListFilters = {};

  const page = asNumber(query.page);
  if (page !== undefined) filters.page = page;

  const limit = asNumber(query.limit);
  if (limit !== undefined) filters.limit = limit;

  const patientId = asString(query.patientId);
  if (patientId !== undefined) filters.patientId = patientId;

  const doctorId = asString(query.doctorId);
  if (doctorId !== undefined) filters.doctorId = doctorId;

  const status = asString(query.status);
  if (status !== undefined) filters.status = status;

  const priority = asString(query.priority);
  if (priority !== undefined) filters.priority = priority;

  const from = asString(query.from) ?? asString(query.startDate);
  if (from !== undefined) filters.from = from;

  const to = asString(query.to) ?? asString(query.endDate);
  if (to !== undefined) filters.to = to;

  return filters;
}

function handleError(res: Response, error: unknown): void {
  if (error instanceof HospitalLabServiceError) {
    res.status(error.statusCode).json({ success: false, error: error.message });
    return;
  }

  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Internal server error',
  });
}

export class HospitalLabController {
  // -------------------------------------------------------------------------
  // Catalog
  // -------------------------------------------------------------------------

  /** GET /api/hospital/lab/tests */
  static async listTests(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const result = await HospitalLabService.listTests(buildTestFilters(req.query), organizationId);

      res.json({ success: true, data: result });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** POST /api/hospital/lab/tests */
  static async createTest(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const body = (req.body || {}) as Record<string, unknown>;
      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(body.organization_id) ?? asString(req.query.organizationId)
      );

      if (!organizationId) {
        res.status(400).json({
          success: false,
          error: 'organizationId is required to create a lab test',
        });
        return;
      }

      const test = await HospitalLabService.createTest(body, organizationId);

      res.status(201).json({ success: true, data: test });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** PUT /api/hospital/lab/tests/:id */
  static async updateTest(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const id = asString(req.params.id);
      if (!id) {
        res.status(400).json({ success: false, error: 'Lab test id is required' });
        return;
      }

      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const test = await HospitalLabService.updateTest(
        id,
        (req.body || {}) as Record<string, unknown>,
        organizationId
      );

      if (!test) {
        res.status(404).json({ success: false, error: 'Lab test not found' });
        return;
      }

      res.json({ success: true, data: test });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** DELETE /api/hospital/lab/tests/:id -- soft delete (is_active = false) */
  static async deactivateTest(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const id = asString(req.params.id);
      if (!id) {
        res.status(400).json({ success: false, error: 'Lab test id is required' });
        return;
      }

      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const test = await HospitalLabService.deactivateTest(id, organizationId);

      if (!test) {
        res.status(404).json({ success: false, error: 'Lab test not found' });
        return;
      }

      res.json({ success: true, data: test });
    } catch (error) {
      handleError(res, error);
    }
  }

  // -------------------------------------------------------------------------
  // Orders
  // -------------------------------------------------------------------------

  /** GET /api/hospital/lab/orders */
  static async listOrders(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const result = await HospitalLabService.listOrders(
        buildOrderFilters(req.query),
        organizationId
      );

      res.json({ success: true, data: result });
    } catch (error) {
      handleError(res, error);
    }
  }

  /**
   * GET /api/hospital/lab/orders/worklist
   * Must stay registered before GET /orders/:id or Express swallows it as an id.
   */
  static async getWorklist(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const result = await HospitalLabService.getWorklist(
        buildOrderFilters(req.query),
        organizationId
      );

      res.json({ success: true, data: result });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** GET /api/hospital/lab/orders/:id */
  static async getOrderById(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const id = asString(req.params.id);
      if (!id) {
        res.status(400).json({ success: false, error: 'Lab order id is required' });
        return;
      }

      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const order = await HospitalLabService.getOrderById(id, organizationId);

      if (!order) {
        res.status(404).json({ success: false, error: 'Lab order not found' });
        return;
      }

      res.json({ success: true, data: order });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** POST /api/hospital/lab/orders -- header + items, prices snapshot from the catalog */
  static async createOrder(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const body = (req.body || {}) as CreateLabOrderInput & { organization_id?: string };
      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(body.organization_id) ?? asString(req.query.organizationId)
      );

      if (!organizationId) {
        res.status(400).json({
          success: false,
          error: 'organizationId is required to create a lab order',
        });
        return;
      }

      const order = await HospitalLabService.createOrder(body, organizationId, identity.userId);

      res.status(201).json({ success: true, data: order });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** POST /api/hospital/lab/orders/:id/status */
  static async updateOrderStatus(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const id = asString(req.params.id);
      if (!id) {
        res.status(400).json({ success: false, error: 'Lab order id is required' });
        return;
      }

      const status = (req.body || {}).status;
      if (!isLabOrderStatus(status)) {
        res.status(400).json({
          success: false,
          error: `status must be one of: ${LAB_ORDER_STATUSES.join(', ')}`,
        });
        return;
      }

      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const order = await HospitalLabService.updateOrderStatus(id, status, organizationId);

      if (!order) {
        res.status(404).json({ success: false, error: 'Lab order not found' });
        return;
      }

      res.json({ success: true, data: order });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** PUT /api/hospital/lab/orders/items/:itemId/result */
  static async recordItemResult(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const itemId = asString(req.params.itemId);
      if (!itemId) {
        res.status(400).json({ success: false, error: 'Lab order item id is required' });
        return;
      }

      const organizationId = resolveLabScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const outcome = await HospitalLabService.recordItemResult(
        itemId,
        (req.body || {}) as LabResultInput,
        organizationId,
        identity.userId
      );

      if (!outcome) {
        res.status(404).json({ success: false, error: 'Lab order item not found' });
        return;
      }

      res.json({ success: true, data: outcome });
    } catch (error) {
      handleError(res, error);
    }
  }
}

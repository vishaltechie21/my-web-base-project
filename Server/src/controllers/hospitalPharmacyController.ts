/**
 * Hospital Management (HMS) -- Pharmacy / Inventory controller.
 *
 * Thin HTTP layer: resolve identity and tenant scope, hand the request to
 * HospitalPharmacyService, map a service error onto its status code. All the
 * stock, FEFO and tenancy rules live in the service.
 */

import { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import {
  HospitalPharmacyService,
  PharmacyServiceError,
  resolveHospitalScope,
} from '../services/hospitalPharmacyService.js';
import type {
  DispenseInput,
  HospitalScope,
  InventoryItemWriteInput,
  ReceiveStockInput,
  StockAdjustInput,
} from '../services/hospitalPharmacyService.js';

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/** Resolves identity + tenant scope, or answers 401 and returns null. */
function resolveScope(req: Request, res: Response): HospitalScope | null {
  const typed = req as CustomRequest;
  const userId = typed.userId;
  const userRole = typed.userRole;

  if (!userId || !userRole) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return null;
  }

  return resolveHospitalScope(userRole, userId, typed.organizationId, req.query['organizationId']);
}

function sendError(res: Response, error: unknown): void {
  if (error instanceof PharmacyServiceError) {
    const body: Record<string, unknown> = { success: false, error: error.message };
    if (error.details) body['details'] = error.details;
    res.status(error.statusCode).json(body);
    return;
  }
  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Internal server error',
  });
}

export class HospitalPharmacyController {
  // -------------------------------------------------------------------------
  // Item master
  // -------------------------------------------------------------------------

  /** GET /api/hospital/pharmacy/items */
  static async listItems(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const result = await HospitalPharmacyService.listItems(scope, {
        page: asString(req.query['page']),
        limit: asString(req.query['limit']),
        search: req.query['search'],
        category: req.query['category'],
        isActive: req.query['isActive'],
        prescriptionRequired: req.query['prescriptionRequired'],
        stockStatus: req.query['stockStatus'] ?? req.query['stock_status'],
        sortBy: req.query['sortBy'],
        sortOrder: req.query['sortOrder'],
      });

      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/pharmacy/medicines */
  static async listMedicines(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      res.json({ success: true, data: await HospitalPharmacyService.listMedicines(scope) });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/pharmacy/items/low-stock */
  static async getLowStockItems(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const result = await HospitalPharmacyService.getLowStockItems(scope, {
        page: asString(req.query['page']),
        limit: asString(req.query['limit']),
      });

      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/pharmacy/items/:id */
  static async getItemById(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const itemId = req.params['id'];
      if (!itemId) {
        res.status(400).json({ success: false, error: 'Item id is required' });
        return;
      }

      const data = await HospitalPharmacyService.getItemById(scope, itemId);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/hospital/pharmacy/items */
  static async createItem(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const data = await HospitalPharmacyService.createItem(
        scope,
        (req.body ?? {}) as InventoryItemWriteInput
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** PUT /api/hospital/pharmacy/items/:id */
  static async updateItem(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const itemId = req.params['id'];
      if (!itemId) {
        res.status(400).json({ success: false, error: 'Item id is required' });
        return;
      }

      const data = await HospitalPharmacyService.updateItem(
        scope,
        itemId,
        (req.body ?? {}) as InventoryItemWriteInput
      );
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** DELETE /api/hospital/pharmacy/items/:id -- soft delete. */
  static async deleteItem(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const itemId = req.params['id'];
      if (!itemId) {
        res.status(400).json({ success: false, error: 'Item id is required' });
        return;
      }

      const data = await HospitalPharmacyService.deactivateItem(scope, itemId);
      res.json({ success: true, data, message: 'Inventory item deactivated' });
    } catch (error) {
      sendError(res, error);
    }
  }

  // -------------------------------------------------------------------------
  // Batches / stock
  // -------------------------------------------------------------------------

  /** GET /api/hospital/pharmacy/batches/expiring?days=90 */
  static async getExpiringBatches(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const result = await HospitalPharmacyService.getExpiringBatches(
        scope,
        req.query['days'],
        {
          page: asString(req.query['page']),
          limit: asString(req.query['limit']),
        }
      );

      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/hospital/pharmacy/batches -- receive stock. */
  static async receiveStock(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const data = await HospitalPharmacyService.receiveStock(
        scope,
        (req.body ?? {}) as ReceiveStockInput
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/hospital/pharmacy/dispense -- FEFO. */
  static async dispense(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const data = await HospitalPharmacyService.dispense(
        scope,
        (req.body ?? {}) as DispenseInput
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/hospital/pharmacy/stock-adjust */
  static async adjustStock(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const data = await HospitalPharmacyService.adjustStock(
        scope,
        (req.body ?? {}) as StockAdjustInput
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/pharmacy/movements -- the stock ledger. */
  static async listMovements(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const result = await HospitalPharmacyService.listMovements(scope, {
        page: asString(req.query['page']),
        limit: asString(req.query['limit']),
        itemId: req.query['item_id'] ?? req.query['itemId'],
        batchId: req.query['batch_id'] ?? req.query['batchId'],
        movementType: req.query['movement_type'] ?? req.query['movementType'],
        from: req.query['from'] ?? req.query['startDate'],
        to: req.query['to'] ?? req.query['endDate'],
      });

      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
    }
  }
}

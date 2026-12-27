/** Pharmacy counter, suppliers, purchases and reports: the thin HTTP layer. */

import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { HospitalCounterService as Counter } from '../services/hospitalCounterService.js';
import { resolveHospitalScope, type HospitalScope } from '../services/hospitalPharmacyService.js';
import { isServiceError, statusOf } from '../utils/serviceHelpers.js';

type Handler = (scope: HospitalScope, req: Request, id: string) => Promise<unknown>;

/** Finds who is asking and for which organization, then answers or explains. */
function answer(handler: Handler, status = 200) {
  return async (req: Request, res: Response): Promise<void> => {
    const { userId, userRole, organizationId } = req as CustomRequest;
    if (!userId || !userRole) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }
    try {
      const scope = resolveHospitalScope(userRole, userId, organizationId, req.query['organizationId']);
      const data = await handler(scope, req, String(req.params['id'] ?? ''));
      res.status(status).json({ success: true, data });
    } catch (error) {
      if (!isServiceError(error)) console.error('[HospitalCounter]', req.method, req.path, error);
      res.status(statusOf(error)).json({
        success: false,
        error: isServiceError(error) ? error.message : 'Something went wrong. Please try again.',
      });
    }
  };
}

export const HospitalCounterController = {
  catalog: answer((scope) => Counter.catalog(scope)),

  sell: answer((scope, req) => Counter.sell(scope, req.body ?? {}), 201),
  listSales: answer((scope, req) => Counter.listSales(scope, req.query)),
  getSale: answer((scope, _req, id) => Counter.getSale(scope, id)),
  voidSale: answer((scope, req, id) => Counter.voidSale(scope, id, req.body?.reason)),

  listSuppliers: answer((scope) => Counter.listSuppliers(scope)),
  createSupplier: answer((scope, req) => Counter.saveSupplier(scope, req.body ?? {}), 201),
  updateSupplier: answer((scope, req, id) => Counter.saveSupplier(scope, req.body ?? {}, id)),
  supplierLedger: answer((scope, _req, id) => Counter.supplierLedger(scope, id)),
  paySupplier: answer((scope, req, id) => Counter.paySupplier(scope, id, req.body ?? {}), 201),

  listPurchases: answer((scope, req) => Counter.listPurchases(scope, req.query)),
  getPurchase: answer((scope, _req, id) => Counter.getPurchase(scope, id)),
  savePurchase: answer((scope, req) => Counter.savePurchase(scope, req.body ?? {}), 201),

  salesReport: answer((scope, req) => Counter.salesReport(scope, req.query['from'], req.query['to'])),
  drugRegister: answer((scope, req) => Counter.drugRegister(scope, req.query)),
};

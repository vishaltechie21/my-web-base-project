/** Pharmacy counter, suppliers, purchases and reports: the thin HTTP layer. */

import { HospitalCounterService as Counter } from '../services/hospitalCounterService.js';
import { answer } from './hospitalAnswer.js';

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

import type { NextFunction, Request, Response } from 'express';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { authz } from '../authorization/routeAuthorizers.js';
import { documentKind, isDocumentKind, isMasterKind, masterKind, type DocumentKindKey, type FactoryPermission, type MasterKindKey } from '../config/factoryKinds.js';
import type { CustomRequest } from '../middleware/auth.js';
import { asRow } from '../services/factoryInput.js';
import { FactoryBillService as Bills } from '../services/factoryBillService.js';
import { answerFor } from '../services/factoryMoney.js';
import { FactoryRecordService as Factory } from '../services/factoryRecordService.js';
import { isReport, readReport, reportPermission, type ReportName } from '../services/factoryReportService.js';
import { FactorySetupService as Setup, type May } from '../services/factorySetupService.js';
import { FactoryWageService as Wages } from '../services/factoryWageService.js';
import { moduleAnswer } from './moduleAnswer.js';

const { answer } = moduleAnswer('Factory');

const mayOf = (req: Request): May => async (permission) => {
  const { authContext } = req as CustomRequest;
  return authContext ? AuthorizationService.can(authContext, 'factory', permission) : false;
};

/** Costs and rates are only sent to people who work with them: buyers see what is bought, planners what is made. */
const forReader = <T>(req: Request, result: Promise<T>, permission: FactoryPermission = 'store'): Promise<T> => answerFor(result, mayOf(req)(permission));

const master = (req: Request) => req.params['kind'] as MasterKindKey;
const paper = (req: Request) => req.params['kind'] as DocumentKindKey;
const paperFor = <T>(req: Request, result: Promise<T>) => forReader(req, result, documentKind(paper(req)).moneyPermission);
const listFor = <T>(req: Request, result: Promise<T>) => {
  const { moneyPermission } = masterKind(master(req));
  return moneyPermission ? forReader(req, result, moneyPermission) : result;
};
const query = (req: Request) => asRow(req.query);
const body = (req: Request) => asRow(req.body);

/** Refuses an unknown kind, and lets each kind say who may save and open it. */
function guard(isKnown: (kind: unknown) => boolean, permissionOf: (kind: string) => FactoryPermission, viewPermissionOf: (kind: string) => FactoryPermission = () => 'view') {
  const known = (req: Request, res: Response, next: NextFunction): void => {
    if (isKnown(req.params['kind'])) next();
    else res.status(404).json({ success: false, error: 'Not found' });
  };
  const check = (permission: (kind: string) => FactoryPermission) => (req: Request, res: Response, next: NextFunction) =>
    authz.factory[permission(String(req.params['kind']))](req as CustomRequest, res, next);
  return { known, maySave: check(permissionOf), mayView: check(viewPermissionOf) };
}

export const masterGuard = guard(isMasterKind, (kind) => masterKind(kind as MasterKindKey).permission);
export const documentGuard = guard(isDocumentKind, (kind) => documentKind(kind as DocumentKindKey).permission, (kind) => documentKind(kind as DocumentKindKey).viewPermission ?? 'view');
/** Each report says who may read it. */
export const reportGuard = guard(isReport, (name) => reportPermission(name as ReportName));

export const FactoryController = {
  setup: answer((scope, req) => Setup.setup(scope, mayOf(req))),
  saveSettings: answer((scope, req) => Setup.saveSettings(scope, body(req), mayOf(req))),
  createSupplier: answer((scope, req) => Setup.createParty(scope, 'supplier', body(req)), 201),
  createCustomer: answer((scope, req) => Setup.createParty(scope, 'customer', body(req)), 201),
  updateSupplier: answer((scope, req, id) => Setup.updateParty(scope, 'supplier', id, body(req))),
  updateCustomer: answer((scope, req, id) => Setup.updateParty(scope, 'customer', id, body(req))),

  board: answer((scope, req) => forReader(req, Factory.board(scope))),
  listStock: answer((scope, req) => forReader(req, Factory.listStock(scope, query(req)))),
  itemLedger: answer((scope, req, id) => forReader(req, Factory.itemLedger(scope, id, query(req)))),
  placeStock: answer((scope, req, id) => Factory.placeStock(scope, id, req.query['kind'])),

  listMasters: answer((scope, req) => listFor(req, Setup.listMasters(scope, master(req), query(req)))),
  createMaster: answer((scope, req) => listFor(req, Setup.saveMaster(scope, master(req), body(req), mayOf(req))), 201),
  updateMaster: answer((scope, req, id) => listFor(req, Setup.saveMaster(scope, master(req), body(req), mayOf(req), id))),
  importMaterials: answer((scope, req) => Setup.importMaterials(scope, body(req)), 201),

  listDocuments: answer((scope, req) => paperFor(req, Factory.listDocuments(scope, paper(req), query(req)))),
  getDocument: answer((scope, req, id) => paperFor(req, Factory.getDocument(scope, paper(req), id))),
  createDocument: answer((scope, req) => (paper(req) === 'wage_sheet' ? Wages.close(scope, body(req)) : paperFor(req, Factory.createDocument(scope, paper(req), body(req)))), 201),
  labelDetails: answer((scope, req, id) => Factory.labelDetails(scope, paper(req), id)),
  updateDocument: answer((scope, req, id) => paperFor(req, Factory.updateDocument(scope, paper(req), id, body(req)))),
  previewBill: answer((scope, req, id) => Bills.preview(scope, paper(req), id, query(req))),
  postBill: answer((scope, req, id) => Bills.post(scope, paper(req), id, body(req)), 201),
  cancelBill: answer((scope, req, id) => Bills.cancel(scope, paper(req), id, body(req)['reason'])),
  report: answer((scope, req) => readReport(scope, String(req.params['kind']), query(req))),
  openWages: answer((scope, req) => Wages.open(scope, query(req)['to'])),
  cancelDocument: answer((scope, req, id) => paperFor(req, Factory.cancelDocument(scope, paper(req), id, body(req)['reason']))),
};

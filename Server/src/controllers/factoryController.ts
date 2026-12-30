import type { NextFunction, Request, Response } from 'express';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { authz } from '../authorization/routeAuthorizers.js';
import { documentKind, isDocumentKind, isMasterKind, masterKind, type DocumentKindKey, type FactoryPermission, type MasterKindKey } from '../config/factoryKinds.js';
import type { CustomRequest } from '../middleware/auth.js';
import { asRow } from '../services/factoryInput.js';
import { answerFor } from '../services/factoryMoney.js';
import { FactoryRecordService as Factory } from '../services/factoryRecordService.js';
import { FactorySetupService as Setup } from '../services/factorySetupService.js';
import { moduleAnswer } from './moduleAnswer.js';

const { answer } = moduleAnswer('Factory');

/** Costs and rates are only sent to people who work with them: buyers see what is bought, planners what is made. */
function forReader<T>(req: Request, result: Promise<T>, permission: FactoryPermission = 'store'): Promise<T> {
  const { authContext } = req as CustomRequest;
  return answerFor(result, authContext ? AuthorizationService.can(authContext, 'factory', permission) : false);
}

const master = (req: Request) => req.params['kind'] as MasterKindKey;
const paper = (req: Request) => req.params['kind'] as DocumentKindKey;
const paperFor = <T>(req: Request, result: Promise<T>) => forReader(req, result, documentKind(paper(req)).moneyPermission);
const query = (req: Request) => asRow(req.query);
const body = (req: Request) => asRow(req.body);

/** Refuses an unknown kind, and lets each kind say who may save it. */
function guard(isKnown: (kind: unknown) => boolean, permissionOf: (kind: string) => FactoryPermission) {
  const known = (req: Request, res: Response, next: NextFunction): void => {
    if (isKnown(req.params['kind'])) next();
    else res.status(404).json({ success: false, error: 'Not found' });
  };
  const maySave = (req: Request, res: Response, next: NextFunction) =>
    authz.factory[permissionOf(String(req.params['kind']))](req as CustomRequest, res, next);
  return { known, maySave };
}

export const masterGuard = guard(isMasterKind, (kind) => masterKind(kind as MasterKindKey).permission);
export const documentGuard = guard(isDocumentKind, (kind) => documentKind(kind as DocumentKindKey).permission);

export const FactoryController = {
  setup: answer((scope) => Setup.setup(scope)),
  saveSettings: answer((scope, req) => Setup.saveSettings(scope, body(req))),
  createSupplier: answer((scope, req) => Setup.createParty(scope, 'supplier', body(req)), 201),
  createCustomer: answer((scope, req) => Setup.createParty(scope, 'customer', body(req)), 201),

  board: answer((scope, req) => forReader(req, Factory.board(scope))),
  listStock: answer((scope, req) => forReader(req, Factory.listStock(scope, query(req)))),
  itemLedger: answer((scope, req, id) => forReader(req, Factory.itemLedger(scope, id, query(req)))),
  placeStock: answer((scope, _req, id) => Factory.placeStock(scope, id)),

  // Only a product has money on it: what is paid at each stage.
  listMasters: answer((scope, req) => {
    const list = Setup.listMasters(scope, master(req), query(req));
    return master(req) === 'style' ? forReader(req, list, 'orders') : list;
  }),
  createMaster: answer((scope, req) => Setup.saveMaster(scope, master(req), body(req)), 201),
  updateMaster: answer((scope, req, id) => Setup.saveMaster(scope, master(req), body(req), id)),
  importMaterials: answer((scope, req) => Setup.importMaterials(scope, body(req)), 201),

  listDocuments: answer((scope, req) => paperFor(req, Factory.listDocuments(scope, paper(req), query(req)))),
  getDocument: answer((scope, req, id) => paperFor(req, Factory.getDocument(scope, paper(req), id))),
  createDocument: answer((scope, req) => paperFor(req, Factory.createDocument(scope, paper(req), body(req))), 201),
  updateDocument: answer((scope, req, id) => paperFor(req, Factory.updateDocument(scope, paper(req), id, body(req)))),
  cancelDocument: answer((scope, req, id) => paperFor(req, Factory.cancelDocument(scope, paper(req), id, body(req)['reason']))),
};

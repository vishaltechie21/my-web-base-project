import type { NextFunction, Request, Response } from 'express';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { authz } from '../authorization/routeAuthorizers.js';
import { documentKind, isDocumentKind, isMasterKind, masterKind, type DocumentKindKey, type MasterKindKey } from '../config/factoryKinds.js';
import type { CustomRequest } from '../middleware/auth.js';
import { asRow } from '../services/factoryInput.js';
import { FactoryRecordService as Factory, withoutMoney } from '../services/factoryRecordService.js';
import { moduleAnswer } from './moduleAnswer.js';

const { answer } = moduleAnswer('Factory');

/** Costs and rates are only sent to people who buy or manage. */
async function forReader<T>(req: Request, result: Promise<T>): Promise<T> {
  const { authContext } = req as CustomRequest;
  const seesMoney = authContext ? await AuthorizationService.can(authContext, 'factory', 'store') : false;
  return seesMoney ? result : withoutMoney(await result);
}

const master = (req: Request) => req.params['kind'] as MasterKindKey;
const paper = (req: Request) => req.params['kind'] as DocumentKindKey;
const query = (req: Request) => asRow(req.query);
const body = (req: Request) => asRow(req.body);

/** Refuses an unknown kind, and lets each kind say who may save it. */
function guard(isKnown: (kind: unknown) => boolean, permissionOf: (kind: string) => 'view' | 'store' | 'manage') {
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
  setup: answer((scope) => Factory.setup(scope)),
  saveSettings: answer((scope, req) => Factory.saveSettings(scope, body(req))),
  createSupplier: answer((scope, req) => Factory.createSupplier(scope, body(req)), 201),

  board: answer((scope, req) => forReader(req, Factory.board(scope))),
  listStock: answer((scope, req) => forReader(req, Factory.listStock(scope, query(req)))),
  itemLedger: answer((scope, req, id) => forReader(req, Factory.itemLedger(scope, id, query(req)))),
  placeStock: answer((scope, _req, id) => Factory.placeStock(scope, id)),

  listMasters: answer((scope, req) => Factory.listMasters(scope, master(req), query(req))),
  createMaster: answer((scope, req) => Factory.saveMaster(scope, master(req), body(req)), 201),
  updateMaster: answer((scope, req, id) => Factory.saveMaster(scope, master(req), body(req), id)),
  importMaterials: answer((scope, req) => Factory.importMaterials(scope, body(req)), 201),

  listDocuments: answer((scope, req) => forReader(req, Factory.listDocuments(scope, paper(req), query(req)))),
  getDocument: answer((scope, req, id) => forReader(req, Factory.getDocument(scope, paper(req), id))),
  createDocument: answer((scope, req) => forReader(req, Factory.createDocument(scope, paper(req), body(req))), 201),
  updateDocument: answer((scope, req, id) => forReader(req, Factory.updateDocument(scope, paper(req), id, body(req)))),
  cancelDocument: answer((scope, req, id) => forReader(req, Factory.cancelDocument(scope, paper(req), id, body(req)['reason']))),
};

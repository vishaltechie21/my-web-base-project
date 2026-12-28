/** Laboratory: the thin HTTP layer. */

import type { Request, Response } from 'express';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import type { CustomRequest } from '../middleware/auth.js';
import { HospitalLabService as Lab } from '../services/hospitalLabService.js';
import { answer, respond } from './hospitalAnswer.js';

/** Only someone who approves reports may say that a test's ranges are right. */
async function mayApprove(req: Request): Promise<boolean> {
  const ctx = (req as CustomRequest).authContext;
  return ctx ? AuthorizationService.can(ctx, 'hospital', 'lab.approve') : false;
}

export const HospitalLabController = {
  listTests: answer((scope, req) => Lab.listTests(scope, req.query)),
  getTest: answer((scope, _req, id) => Lab.getTest(scope, id)),
  createTest: answer(async (scope, req) => Lab.saveTest(scope, req.body ?? {}, await mayApprove(req)), 201),
  updateTest: answer(async (scope, req, id) => Lab.saveTest(scope, req.body ?? {}, await mayApprove(req), id)),
  addReadyTests: answer((scope, req) => Lab.addReadyTests(scope, req.body?.tests), 201),

  listOrders: answer((scope, req) => Lab.listOrders(scope, req.query)),
  worklist: answer((scope) => Lab.worklist(scope)),
  summary: answer((scope) => Lab.getWorklistSummary(scope)),
  getOrder: answer((scope, _req, id) => Lab.getOrder(scope, id)),
  createOrder: answer((scope, req) => Lab.createOrder(scope, req.body ?? {}), 201),
  collectSample: answer((scope, req, id) => Lab.collectSample(scope, id, req.body?.collected_at)),
  rejectSample: answer((scope, req, id) => Lab.rejectSample(scope, id, req.body?.reason)),
  cancelOrder: answer((scope, req, id) => Lab.cancelOrder(scope, id, req.body?.reason)),

  saveResults: answer((scope, req, id) => Lab.saveResults(scope, id, req.body?.items, req.body?.reason)),
  addCriticalLog: answer((scope, req, id) => Lab.addCriticalLog(scope, id, req.body ?? {}), 201),
  approve: answer((scope, _req, id) => Lab.approve(scope, id)),
  reopen: answer((scope, req, id) => Lab.reopen(scope, id, req.body?.reason)),
  getSignatory: answer((scope) => Lab.getSignatory(scope)),
  saveSignatory: answer((scope, req) => Lab.saveSignatory(scope, req.body ?? {})),

  /** GET /api/public/hospital/reports/:token (unauthenticated) */
  publicReport: (req: Request, res: Response) => respond(req, res, () => Lab.publicReport(String(req.params['token']))),
};

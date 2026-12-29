import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { statusOf } from '../utils/serviceHelpers.js';
import { HrmsAssetService, type AssetScope } from '../services/hrmsAssetService.js';

function resolveScope(req: Request, res: Response): AssetScope | null {
  const typed = req as CustomRequest;
  if (!typed.userId || !typed.userRole) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return null;
  }
  const requestedOrg =
    typeof req.query['organizationId'] === 'string' && req.query['organizationId'].trim()
      ? req.query['organizationId'].trim()
      : null;
  const organizationId =
    typed.userRole === 'administrator' ? requestedOrg : typed.organizationId || typed.userId;
  return { organizationId, actorId: typed.userId, role: typed.userRole };
}

function wrap(fn: (scope: AssetScope, req: Request) => Promise<unknown>, okStatus = 200) {
  return async (req: Request, res: Response) => {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;
      const data = await fn(scope, req);
      res.status(okStatus).json({ success: true, data });
    } catch (err) {
      res.status(statusOf(err)).json({
        success: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
  };
}

export const HrmsAssetController = {
  dashboard: wrap((s) => HrmsAssetService.getDashboard(s)),
  listAssets: wrap((s, req) => HrmsAssetService.listAssets(s, req.query)),
  getAsset: wrap((s, req) => HrmsAssetService.getAssetById(s, String(req.params['id']))),
  createAsset: wrap((s, req) => HrmsAssetService.createAsset(s, req.body ?? {}), 201),
  updateAsset: wrap((s, req) => HrmsAssetService.updateAsset(s, String(req.params['id']), req.body ?? {})),
  retireAsset: wrap((s, req) => HrmsAssetService.retireAsset(s, String(req.params['id']), req.body?.reason)),
  bulkImport: wrap((s, req) => HrmsAssetService.bulkImportAssets(s, req.body?.items), 201),

  listAssignments: wrap((s, req) => HrmsAssetService.listAssignments(s, req.query)),
  assignAsset: wrap((s, req) => HrmsAssetService.assignAsset(s, String(req.params['id']), req.body ?? {}), 201),
  returnAsset: wrap((s, req) => HrmsAssetService.returnAsset(s, String(req.params['id']), req.body ?? {})),
  updateRecovery: wrap((s, req) => HrmsAssetService.updateRecovery(s, String(req.params['assignmentId']), req.body ?? {})),

  listRequests: wrap((s, req) => HrmsAssetService.listActivities(s, 'request', req.query)),
  approveRequest: wrap((s, req) => HrmsAssetService.decideRequest(s, String(req.params['id']), 'approve', req.body ?? {})),
  rejectRequest: wrap((s, req) => HrmsAssetService.decideRequest(s, String(req.params['id']), 'reject', req.body ?? {})),
  fulfillRequest: wrap((s, req) => HrmsAssetService.decideRequest(s, String(req.params['id']), 'fulfill', req.body ?? {})),

  listMaintenance: wrap((s, req) => HrmsAssetService.listActivities(s, 'maintenance', req.query)),
  createMaintenance: wrap((s, req) => HrmsAssetService.createMaintenance(s, String(req.params['id']), req.body ?? {}), 201),
  updateMaintenance: wrap((s, req) => HrmsAssetService.updateMaintenance(s, String(req.params['maintId']), req.body ?? {})),

  listAudits: wrap((s, req) => HrmsAssetService.listActivities(s, 'audit', req.query)),
  createAudit: wrap((s, req) => HrmsAssetService.createAudit(s, req.body ?? {}), 201),
  updateAudit: wrap((s, req) => HrmsAssetService.updateAudit(s, String(req.params['auditId']), req.body ?? {})),

  report: wrap((s, req) => HrmsAssetService.getReport(s, String(req.params['type'] || 'all'))),

  // ESS
  getMyAssets: wrap((s) => HrmsAssetService.getMyAssets(s)),
  acknowledge: wrap((s, req) => HrmsAssetService.acknowledgeAssignment(s, String(req.params['assignmentId']), req.body ?? {})),
  getMyRequests: wrap((s) => HrmsAssetService.getMyRequests(s)),
  createMyRequest: wrap((s, req) => HrmsAssetService.createMyRequest(s, req.body ?? {}), 201),
};

import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';
import { HrmsAssetController as Assets } from '../controllers/hrmsAssetController.js';

/** Mounted at /api/hrms/assets */
const router = Router();
const {
  assetsView,
  assetsManage,
  assetsAssign,
  assetsRequestsApprove,
  assetsMaintenanceManage,
  assetsAuditsManage,
  assetsRecoveryManage,
  assetsReportsView,
  assetsDelete,
} = authz.hrms;

router.use(authenticateJWT);

router.get('/dashboard', assetsView, Assets.dashboard);
router.get('/reports/:type', assetsReportsView, Assets.report);
router.get('/assignments', assetsView, Assets.listAssignments);
router.patch('/assignments/:assignmentId/recovery', assetsRecoveryManage, Assets.updateRecovery);

router.get('/requests', assetsView, Assets.listRequests);
router.post('/requests/:id/approve', assetsRequestsApprove, Assets.approveRequest);
router.post('/requests/:id/reject', assetsRequestsApprove, Assets.rejectRequest);
router.post('/requests/:id/fulfill', assetsAssign, Assets.fulfillRequest);

router.get('/maintenance', assetsView, Assets.listMaintenance);
router.put('/maintenance/:maintId', assetsMaintenanceManage, Assets.updateMaintenance);

router.get('/audits', assetsView, Assets.listAudits);
router.post('/audits', assetsAuditsManage, Assets.createAudit);
router.patch('/audits/:auditId', assetsAuditsManage, Assets.updateAudit);

router.get('/', assetsView, Assets.listAssets);
router.post('/', assetsManage, Assets.createAsset);
router.post('/import', assetsManage, Assets.bulkImport);
router.get('/:id', assetsView, Assets.getAsset);
router.put('/:id', assetsManage, Assets.updateAsset);
router.delete('/:id', assetsDelete, Assets.retireAsset);
router.post('/:id/assign', assetsAssign, Assets.assignAsset);
router.post('/:id/return', assetsAssign, Assets.returnAsset);
router.post('/:id/maintenance', assetsMaintenanceManage, Assets.createMaintenance);

export default router;

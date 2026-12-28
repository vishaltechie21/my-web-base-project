import { Router } from 'express';
import { HospitalLabController as Lab } from '../controllers/hospitalLabController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/** Mounted at /api/hospital/lab */
const router = Router();
const { labView, labOrder, labResult, labCatalog, labApprove } = authz.hospital;

router.use(authenticateJWT);

// --- Tests and packages ---
router.get('/tests', labView, Lab.listTests);
router.get('/tests/:id', labView, Lab.getTest);
router.post('/tests', labCatalog, Lab.createTest);
router.post('/tests/ready', labCatalog, Lab.addReadyTests);
router.put('/tests/:id', labCatalog, Lab.updateTest);

// --- Orders. Keep /orders/worklist and /summary above /orders/:id. ---
router.get('/summary', labView, Lab.summary);
router.get('/orders', labView, Lab.listOrders);
router.get('/orders/worklist', labView, Lab.worklist);
router.get('/orders/:id', labView, Lab.getOrder);
router.post('/orders', labOrder, Lab.createOrder);
router.post('/orders/:id/sample', labOrder, Lab.collectSample);
router.post('/orders/:id/sample/reject', labOrder, Lab.rejectSample);
router.post('/orders/:id/cancel', labOrder, Lab.cancelOrder);

// --- Results are entered by the technician and approved by the pathologist ---
router.put('/orders/:id/results', labResult, Lab.saveResults);
router.post('/orders/:id/critical-logs', labResult, Lab.addCriticalLog);
router.post('/orders/:id/approve', labApprove, Lab.approve);
router.post('/orders/:id/reopen', labApprove, Lab.reopen);
router.get('/signatory', labApprove, Lab.getSignatory);
router.put('/signatory', labApprove, Lab.saveSignatory);

export default router;

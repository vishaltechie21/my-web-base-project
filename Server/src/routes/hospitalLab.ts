import { Router } from 'express';
import { HospitalLabController } from '../controllers/hospitalLabController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/** Mounted at /api/hospital/lab */
const router = Router();

router.use(authenticateJWT);

// --- Test catalog: reads need lab.view, writes need lab.catalog ---
router.get('/tests', authz.hospital.labView, HospitalLabController.listTests);
router.post('/tests', authz.hospital.labCatalog, HospitalLabController.createTest);
router.put('/tests/:id', authz.hospital.labCatalog, HospitalLabController.updateTest);
router.delete('/tests/:id', authz.hospital.labCatalog, HospitalLabController.deactivateTest);

// --- Orders ---
// Keep /orders/worklist and /orders/items/... above /orders/:id -- Express would
// otherwise match them as an order id.
router.get('/orders/worklist', authz.hospital.labView, HospitalLabController.getWorklist);
router.put(
  '/orders/items/:itemId/result',
  authz.hospital.labResult,
  HospitalLabController.recordItemResult
);

router.get('/orders', authz.hospital.labView, HospitalLabController.listOrders);
router.post('/orders', authz.hospital.labOrder, HospitalLabController.createOrder);

router.get('/orders/:id', authz.hospital.labView, HospitalLabController.getOrderById);
router.post('/orders/:id/status', authz.hospital.labOrder, HospitalLabController.updateOrderStatus);

export default router;

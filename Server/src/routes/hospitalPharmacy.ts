/**
 * Hospital Management (HMS) -- Pharmacy / Inventory routes.
 * Mounted at /api/hospital/pharmacy.
 *
 * Literal paths are registered before their ':id' siblings so that
 * /items/low-stock and /batches/expiring are never swallowed by the
 * parameterised routes.
 */

import { Router } from 'express';
import { HospitalPharmacyController } from '../controllers/hospitalPharmacyController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

// --- For prescribers -------------------------------------------------------
router.get('/medicines', authz.hospital.medicinesView, HospitalPharmacyController.listMedicines);

// --- Item master -----------------------------------------------------------
router.get('/items/low-stock', authz.hospital.pharmacyView, HospitalPharmacyController.getLowStockItems);
router.get('/items', authz.hospital.pharmacyView, HospitalPharmacyController.listItems);
router.post('/items', authz.hospital.pharmacyManage, HospitalPharmacyController.createItem);
router.get('/items/:id', authz.hospital.pharmacyView, HospitalPharmacyController.getItemById);
router.put('/items/:id', authz.hospital.pharmacyManage, HospitalPharmacyController.updateItem);
router.delete('/items/:id', authz.hospital.pharmacyManage, HospitalPharmacyController.deleteItem);

// --- Batches ---------------------------------------------------------------
router.get('/batches/expiring', authz.hospital.pharmacyView, HospitalPharmacyController.getExpiringBatches);
router.post('/batches', authz.hospital.pharmacyManage, HospitalPharmacyController.receiveStock);

// --- Stock ledger ----------------------------------------------------------
router.post('/dispense', authz.hospital.pharmacyDispense, HospitalPharmacyController.dispense);
router.post('/stock-adjust', authz.hospital.pharmacyStockAdjust, HospitalPharmacyController.adjustStock);
router.get('/movements', authz.hospital.pharmacyView, HospitalPharmacyController.listMovements);

export default router;

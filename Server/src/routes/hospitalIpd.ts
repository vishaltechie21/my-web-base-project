import { Router } from 'express';
import { HospitalIpdController } from '../controllers/hospitalIpdController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/**
 * Mount path: /api/hospital/ipd
 *
 * Wards and beds are estate: changing them is `ipdManage`. Admitting,
 * transferring and discharging are ward-clerk work and sit behind their own
 * permissions, so a clerk can move patients without being able to add beds.
 */
const router = Router();

router.use(authenticateJWT);

router.get('/summary', authz.hospital.ipdView, HospitalIpdController.summary);

// Wards
router.get('/wards', authz.hospital.ipdView, HospitalIpdController.list);
router.get('/wards/:id', authz.hospital.ipdView, HospitalIpdController.getWard);
router.post('/wards', authz.hospital.ipdManage, HospitalIpdController.createWard);
router.put('/wards/:id', authz.hospital.ipdManage, HospitalIpdController.updateWard);
// Soft delete: refused with 409 while any bed in the ward is occupied.
router.delete('/wards/:id', authz.hospital.ipdManage, HospitalIpdController.deactivateWard);

// Beds
router.get('/beds', authz.hospital.ipdView, HospitalIpdController.listBeds);
router.post('/beds', authz.hospital.ipdManage, HospitalIpdController.createBed);
router.put('/beds/:id', authz.hospital.ipdManage, HospitalIpdController.updateBed);
// Soft delete: refused with 409 while the bed is occupied.
router.delete('/beds/:id', authz.hospital.ipdManage, HospitalIpdController.deactivateBed);

// Admissions
router.get('/admissions', authz.hospital.ipdView, HospitalIpdController.listAdmissions);
router.get('/admissions/:id', authz.hospital.ipdView, HospitalIpdController.getAdmission);
router.post('/admissions', authz.hospital.ipdAdmit, HospitalIpdController.admit);
router.post(
  '/admissions/:id/assign-bed',
  authz.hospital.ipdTransfer,
  HospitalIpdController.assignBed
);
router.post('/admissions/:id/transfer', authz.hospital.ipdTransfer, HospitalIpdController.transfer);
router.post(
  '/admissions/:id/discharge',
  authz.hospital.ipdDischarge,
  HospitalIpdController.discharge
);

export default router;

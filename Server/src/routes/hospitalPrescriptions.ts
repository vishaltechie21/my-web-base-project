import { Router } from 'express';
import { HospitalPrescriptionController } from '../controllers/hospitalPrescriptionController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/** Mounted at /api/hospital/prescriptions */
const router = Router();

router.use(authenticateJWT);

// Keep /follow-ups above /:id -- Express would otherwise match it as an id.
router.get(
  '/follow-ups',
  authz.hospital.prescriptionsView,
  HospitalPrescriptionController.listFollowUps
);

router.get('/', authz.hospital.prescriptionsView, HospitalPrescriptionController.listPrescriptions);
router.post(
  '/',
  authz.hospital.prescriptionsCreate,
  HospitalPrescriptionController.createPrescription
);

router.get(
  '/:id',
  authz.hospital.prescriptionsView,
  HospitalPrescriptionController.getPrescriptionById
);
router.put(
  '/:id',
  authz.hospital.prescriptionsUpdate,
  HospitalPrescriptionController.updatePrescription
);
router.post(
  '/:id/status',
  authz.hospital.prescriptionsUpdate,
  HospitalPrescriptionController.updatePrescriptionStatus
);

export default router;

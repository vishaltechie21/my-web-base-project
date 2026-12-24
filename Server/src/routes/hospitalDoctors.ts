import { Router } from 'express';
import { HospitalDoctorController } from '../controllers/hospitalDoctorController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/** Mount path: /api/hospital/doctors */
const router = Router();

router.use(authenticateJWT);

router.get('/', authz.hospital.doctorsView, HospitalDoctorController.list);
// A doctor is an existing `users` row with a clinical profile attached.
router.post('/', authz.hospital.doctorsManage, HospitalDoctorController.create);

// Declared before '/:id' so the literal segment is not captured as a doctor id.
router.put(
  '/availability/:availId',
  authz.hospital.doctorsSchedule,
  HospitalDoctorController.updateAvailability
);
router.delete(
  '/availability/:availId',
  authz.hospital.doctorsSchedule,
  HospitalDoctorController.deleteAvailability
);

router.get('/:id/availability', authz.hospital.doctorsView, HospitalDoctorController.listAvailability);
router.post(
  '/:id/availability',
  authz.hospital.doctorsSchedule,
  HospitalDoctorController.createAvailability
);
router.get('/:id/slots', authz.hospital.doctorsView, HospitalDoctorController.getSlots);

router.get('/:id', authz.hospital.doctorsView, HospitalDoctorController.getById);
router.put('/:id', authz.hospital.doctorsManage, HospitalDoctorController.update);
// Soft delete: sets is_active = false. The user account itself is untouched.
router.delete('/:id', authz.hospital.doctorsManage, HospitalDoctorController.deactivate);

export default router;

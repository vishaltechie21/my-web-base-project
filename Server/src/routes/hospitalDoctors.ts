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

// Declared before '/:id' so the literal segments are not captured as a doctor id.
router.get('/me', authz.hospital.module, HospitalDoctorController.getMine);
router.put(
  '/availability/:availId',
  HospitalDoctorController.authorizeSchedule,
  HospitalDoctorController.updateAvailability
);
router.delete(
  '/availability/:availId',
  HospitalDoctorController.authorizeSchedule,
  HospitalDoctorController.deleteAvailability
);

router.get('/:id/availability', authz.hospital.doctorsView, HospitalDoctorController.listAvailability);
router.post(
  '/:id/availability',
  HospitalDoctorController.authorizeSchedule,
  HospitalDoctorController.createAvailability
);
router.get('/:id/slots', authz.hospital.doctorsView, HospitalDoctorController.getSlots);

router.get('/:id', authz.hospital.doctorsView, HospitalDoctorController.getById);
router.put('/:id', authz.hospital.doctorsManage, HospitalDoctorController.update);
// Soft delete: sets is_active = false. The user account itself is untouched.
router.delete('/:id', authz.hospital.doctorsManage, HospitalDoctorController.deactivate);

export default router;

import { Router } from 'express';
import { HospitalDoctorController } from '../controllers/hospitalDoctorController.js';

/**
 * Mount path: /api/public/hospital/doctors
 * Unauthenticated endpoints backing shareable doctor public profiles (`/dr/:id`).
 * Only clinic-safe fields are returned; no personal doctor emails/phones or patient data.
 */
const router = Router();

router.get('/:id/slots', HospitalDoctorController.getPublicSlots);
router.get('/:id', HospitalDoctorController.getPublicProfile);

export default router;

import { Router } from 'express';
import { HospitalLabController } from '../controllers/hospitalLabController.js';
import { publicRateLimit } from '../middleware/publicRateLimit.js';

/**
 * Mount path: /api/public/hospital/reports
 * Opened by the QR code on a lab report. Says whether the report is real and
 * which version is the latest; it never sends a result or a patient's name.
 */
const router = Router();

router.get('/:token', publicRateLimit(60, 10 * 60 * 1000), HospitalLabController.publicReport);

export default router;

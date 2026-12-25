import { Router } from 'express';
import { HospitalDashboardController } from '../controllers/hospitalDashboardController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

router.get('/stats', authz.hospital.dashboardView, HospitalDashboardController.getStats);

export default router;

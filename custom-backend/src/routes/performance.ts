import { Router } from 'express';
import { PerformanceController } from '../controllers/performanceController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/my', PerformanceController.getMyPerformance);
router.get('/team', PerformanceController.getTeamPerformance);
router.get('/hr', PerformanceController.getHrPerformance);
router.get('/org', PerformanceController.getOrganizationPerformance);
router.post('/recalculate', PerformanceController.recalculate);

export default router;



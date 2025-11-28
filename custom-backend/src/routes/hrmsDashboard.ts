import { Router } from 'express';
import { HrmsDashboardController } from '../controllers/hrmsDashboardController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/org', HrmsDashboardController.getOrganizationDashboard);
router.get('/hr', HrmsDashboardController.getHrDashboard);
router.get('/manager', HrmsDashboardController.getManagerDashboard);
router.get('/agent', HrmsDashboardController.getAgentDashboard);

export default router;



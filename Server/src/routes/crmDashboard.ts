import { Router } from 'express';
import { CrmDashboardController } from '../controllers/crmDashboardController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/', CrmDashboardController.getDashboard);
router.get('/analytics/system', CrmDashboardController.getSystemAnalytics);
router.get('/analytics/pipeline', CrmDashboardController.getPipelineAnalytics);

export default router;

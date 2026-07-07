import { Router } from 'express';
import { CrmDashboardController } from '../controllers/crmDashboardController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/', authz.crm.dashboard, CrmDashboardController.getDashboard);
router.get('/analytics/system', authz.crm.dashboard, CrmDashboardController.getSystemAnalytics);
router.get('/analytics/pipeline', authz.crm.dashboard, CrmDashboardController.getPipelineAnalytics);

export default router;

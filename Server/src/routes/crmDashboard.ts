import { Router } from 'express';
import { CrmDashboardController } from '../controllers/crmDashboardController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/', authz.leads.view, CrmDashboardController.getDashboard);
router.get('/analytics/system', authz.leads.view, CrmDashboardController.getSystemAnalytics);
router.get('/analytics/pipeline', authz.leads.view, CrmDashboardController.getPipelineAnalytics);

export default router;

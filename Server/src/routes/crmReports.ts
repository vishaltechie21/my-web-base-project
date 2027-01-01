import { Router } from 'express';
import { authz } from '../authorization/routeAuthorizers.js';
import { CrmReportController } from '../controllers/crmReportController.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = Router();

router.use(authenticateJWT);

router.get('/leads', authz.leads.view, CrmReportController.leads);
router.get('/deals', authz.deals.view, CrmReportController.deals);
router.get('/sales', authz.crmSales.view, CrmReportController.sales);
router.get('/calls', authz.calling.historyView, CrmReportController.calls);

export default router;

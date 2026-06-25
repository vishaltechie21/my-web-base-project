import { Router } from 'express';
import { PerformanceController } from '../controllers/performanceController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/my', PerformanceController.getMyPerformance);
router.get('/team', PerformanceController.getTeamPerformance);
router.get('/hr', authz.hrms.performanceManage, PerformanceController.getHrPerformance);
router.get('/org', authz.hrms.performanceManage, PerformanceController.getOrganizationPerformance);
router.post('/recalculate', authz.hrms.performanceManage, PerformanceController.recalculate);

router.get('/kpi/templates', authz.hrms.performanceManage, PerformanceController.getKPITemplates);
router.post('/kpi/templates', authz.hrms.performanceManage, PerformanceController.createKPITemplate);
router.get('/kpis', authz.hrms.performanceManage, PerformanceController.getEmployeeKPIs);
router.post('/kpis/assign', authz.hrms.performanceManage, PerformanceController.assignKPI);
router.put('/kpis/:id/value', authz.hrms.performanceManage, PerformanceController.updateKPIValue);

router.get('/appraisals', authz.hrms.performanceManage, PerformanceController.getAppraisals);
router.post('/appraisals', authz.hrms.performanceManage, PerformanceController.createAppraisal);
router.put('/appraisals/:id', authz.hrms.performanceManage, PerformanceController.updateAppraisal);
router.post('/appraisals/feedback', PerformanceController.submitAppraisalFeedback);
router.get('/evaluate', authz.hrms.performanceManage, PerformanceController.evaluatePerformance);

export default router;

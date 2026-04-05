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


  
// Management routes
router.get('/kpi/templates', PerformanceController.getKPITemplates);
router.post('/kpi/templates', PerformanceController.createKPITemplate);
router.get('/kpis', PerformanceController.getEmployeeKPIs);
router.post('/kpis/assign', PerformanceController.assignKPI);
router.put('/kpis/:id/value', PerformanceController.updateKPIValue);

router.get('/appraisals', PerformanceController.getAppraisals);
router.post('/appraisals', PerformanceController.createAppraisal);
router.put('/appraisals/:id', PerformanceController.updateAppraisal);
router.post('/appraisals/feedback', PerformanceController.submitAppraisalFeedback);
router.get('/evaluate', PerformanceController.evaluatePerformance);

export default router;

 

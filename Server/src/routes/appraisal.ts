import { Router } from 'express';
import { AppraisalController } from '../controllers/appraisalController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/data/:employeeId', authz.hrms.performanceManage, AppraisalController.getEmployeeAppraisalData);
router.post('/evaluate', authz.hrms.performanceManage, AppraisalController.evaluate);
router.post('/submit', authz.hrms.performanceManage, AppraisalController.submit);
router.get('/history/:employeeId', authz.hrms.performanceManage, AppraisalController.getHistory);

export default router;

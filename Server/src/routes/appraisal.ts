import { Router } from 'express';
import { AppraisalController } from '../controllers/appraisalController.js';

const router = Router();

router.get('/data/:employeeId', AppraisalController.getEmployeeAppraisalData);
router.post('/evaluate', AppraisalController.evaluate);
router.post('/submit', AppraisalController.submit);
router.get('/history/:employeeId', AppraisalController.getHistory);

export default router;

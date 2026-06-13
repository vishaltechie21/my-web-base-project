import { Router } from 'express';
import { WorkingDayPlanController } from '../controllers/workingDayPlanController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/api/working-day-plans/:organizationId', authz.hrms.attendanceManage, WorkingDayPlanController.getPlans);
router.get('/api/working-day-plans/plan/:id', authz.hrms.attendanceManage, WorkingDayPlanController.getPlanById);
router.post('/api/working-day-plans', authz.hrms.attendanceManage, WorkingDayPlanController.createPlan);
router.put('/api/working-day-plans/:id', authz.hrms.attendanceManage, WorkingDayPlanController.updatePlan);
router.delete('/api/working-day-plans/:id', authz.hrms.attendanceManage, WorkingDayPlanController.deletePlan);
router.post('/api/working-day-plans/assign', authz.hrms.attendanceManage, WorkingDayPlanController.assignPlan);
router.get('/api/working-day-plans/count/:id', authz.hrms.attendanceManage, WorkingDayPlanController.getEmployeeCount);

export default router;

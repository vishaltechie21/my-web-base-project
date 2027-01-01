import { Router } from 'express';
import { workScheduleController } from '../controllers/workScheduleController.js';
import { WORKING_DAY_PLAN } from '../services/workScheduleService.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();
const plans = workScheduleController(WORKING_DAY_PLAN, 'planId');

router.use(extractUserFromHeaders);

router.get('/api/working-day-plans/:organizationId', authz.hrms.attendanceManage, plans.list);
router.get('/api/working-day-plans/plan/:id', authz.hrms.attendanceManage, plans.get);
router.post('/api/working-day-plans', authz.hrms.attendanceManage, plans.create);
router.put('/api/working-day-plans/:id', authz.hrms.attendanceManage, plans.update);
router.delete('/api/working-day-plans/:id', authz.hrms.attendanceManage, plans.remove);
router.post('/api/working-day-plans/assign', authz.hrms.attendanceManage, plans.assign);
router.get('/api/working-day-plans/count/:id', authz.hrms.attendanceManage, plans.countPeople);

export default router;

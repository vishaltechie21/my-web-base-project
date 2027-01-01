import { Router } from 'express';
import { workScheduleController } from '../controllers/workScheduleController.js';
import { SHIFT } from '../services/workScheduleService.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();
const shifts = workScheduleController(SHIFT, 'shiftId');

router.use(extractUserFromHeaders);

router.get('/api/working-shifts/:organizationId', authz.hrms.attendanceManage, shifts.list);
router.get('/api/working-shifts/shift/:id', authz.hrms.attendanceManage, shifts.get);
router.post('/api/working-shifts', authz.hrms.attendanceManage, shifts.create);
router.put('/api/working-shifts/:id', authz.hrms.attendanceManage, shifts.update);
router.delete('/api/working-shifts/:id', authz.hrms.attendanceManage, shifts.remove);
router.post('/api/working-shifts/assign', authz.hrms.attendanceManage, shifts.assign);

export default router;

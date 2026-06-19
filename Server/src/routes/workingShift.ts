import { Router } from 'express';
import { ShiftController } from '../controllers/shiftController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/api/working-shifts/:organizationId', authz.hrms.attendanceManage, ShiftController.getShifts);
router.get('/api/working-shifts/shift/:id', authz.hrms.attendanceManage, ShiftController.getShiftById);
router.post('/api/working-shifts', authz.hrms.attendanceManage, ShiftController.createShift);
router.put('/api/working-shifts/:id', authz.hrms.attendanceManage, ShiftController.updateShift);
router.delete('/api/working-shifts/:id', authz.hrms.attendanceManage, ShiftController.deleteShift);
router.post('/api/working-shifts/assign', authz.hrms.attendanceManage, ShiftController.assignShift);

export default router;

import { Router } from 'express';
import { HrController } from '../controllers/hrController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.post('/users', HrController.createHrUser);
router.get('/users', HrController.getHrUsers);
router.put('/users/:hrId/permissions', HrController.updateHrPermissions);

router.post('/assign', HrController.assignEmployee);
router.post('/unassign', HrController.unassignEmployee);

router.get('/employees', HrController.getHrEmployees);
router.get('/leaves', HrController.getHrLeaves);
router.post('/leaves/:leaveRequestId/status', HrController.updateLeaveStatus);
router.get('/attendance', HrController.getHrAttendance);

export default router;


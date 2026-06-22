import { Router } from 'express';
import { HrController } from '../controllers/hrController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.post('/users', authz.hrms.employeesCreate, HrController.createHrUser);
router.get('/users', authz.hrms.employeesView, HrController.getHrUsers);
router.put('/users/:hrId/permissions', authz.hrms.employeesEdit, HrController.updateHrPermissions);

router.post('/assign', authz.hrms.employeesEdit, HrController.assignEmployee);
router.post('/unassign', authz.hrms.employeesEdit, HrController.unassignEmployee);

router.get('/employees', authz.hrms.employeesView, HrController.getHrEmployees);
router.get('/leaves', authz.hrms.leavesApprove, HrController.getHrLeaves);
router.post('/leaves/:leaveRequestId/status', authz.hrms.leavesApprove, HrController.updateLeaveStatus);
router.get('/attendance', authz.hrms.attendanceManage, HrController.getHrAttendance);

export default router;

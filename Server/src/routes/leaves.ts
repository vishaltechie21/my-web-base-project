import { Router } from 'express';
import { LeaveController } from '../controllers/leaveController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

router.get('/types', authz.hrmsEmployee.access, LeaveController.getLeaveTypes);
router.post('/types', authz.hrms.leavesApprove, LeaveController.createLeaveType);
router.put('/types/:id', authz.hrms.leavesApprove, LeaveController.updateLeaveType);
router.delete('/types/:id', authz.hrms.leavesApprove, LeaveController.deactivateLeaveType);

router.post('/request', authz.hrmsEmployee.access, LeaveController.requestLeave);
router.post('/cancel/:id', authz.hrmsEmployee.access, LeaveController.cancelLeave);
router.get('/requests', authz.hrmsEmployee.access, LeaveController.getLeaveRequests);
router.post('/approve', authz.hrms.leavesApprove, LeaveController.approveLeave);
router.post('/reject', authz.hrms.leavesApprove, LeaveController.rejectLeave);

// Your own balance, or that of staff: the controller checks which.
router.post('/balances/initialize', authz.hrmsEmployee.access, LeaveController.initializeBalances);
router.post('/balances/override', authz.hrms.leavesApprove, LeaveController.overrideBalance);
router.get('/balance', authz.hrmsEmployee.access, LeaveController.getLeaveBalance);
router.get('/calendar', authz.hrmsEmployee.access, LeaveController.getLeaveCalendar);

router.get('/holidays', authz.hrmsEmployee.access, LeaveController.getHolidays);
router.post('/holidays', authz.hrms.leavesApprove, LeaveController.createHoliday);
router.put('/holidays/:id', authz.hrms.leavesApprove, LeaveController.updateHoliday);
router.delete('/holidays/:id', authz.hrms.leavesApprove, LeaveController.deleteHoliday);

export default router;

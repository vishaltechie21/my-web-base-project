import { Router } from 'express';
import { LeaveController } from '../controllers/leaveController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

router.get('/types', LeaveController.getLeaveTypes);
router.post('/types', authz.hrms.leavesApprove, LeaveController.createLeaveType);
router.put('/types/:id', authz.hrms.leavesApprove, LeaveController.updateLeaveType);
router.delete('/types/:id', authz.hrms.leavesApprove, LeaveController.deactivateLeaveType);

router.post('/request', LeaveController.requestLeave);
router.post('/cancel/:id', LeaveController.cancelLeave);
router.get('/requests', LeaveController.getLeaveRequests);
router.post('/approve', authz.hrms.leavesApprove, LeaveController.approveLeave);
router.post('/reject', authz.hrms.leavesApprove, LeaveController.rejectLeave);

router.post('/balances/initialize', authz.hrms.leavesApprove, LeaveController.initializeBalances);
router.post('/balances/override', authz.hrms.leavesApprove, LeaveController.overrideBalance);
router.get('/balance', LeaveController.getLeaveBalance);
router.get('/calendar', LeaveController.getLeaveCalendar);

router.get('/holidays', LeaveController.getHolidays);
router.post('/holidays', authz.hrms.leavesApprove, LeaveController.createHoliday);
router.put('/holidays/:id', authz.hrms.leavesApprove, LeaveController.updateHoliday);
router.delete('/holidays/:id', authz.hrms.leavesApprove, LeaveController.deleteHoliday);

export default router;

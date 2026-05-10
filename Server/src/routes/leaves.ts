import { Router } from 'express';
import { LeaveController } from '../controllers/leaveController.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all routes
router.use(authenticateJWT);

// Leave routes
router.get('/types', LeaveController.getLeaveTypes);
router.post('/types', LeaveController.createLeaveType);
router.put('/types/:id', LeaveController.updateLeaveType);
router.delete('/types/:id', LeaveController.deactivateLeaveType);

router.post('/request', LeaveController.requestLeave);
router.post('/cancel/:id', LeaveController.cancelLeave);
router.get('/requests', LeaveController.getLeaveRequests);
router.post('/approve', LeaveController.approveLeave);
router.post('/reject', LeaveController.rejectLeave);

router.post('/balances/initialize', LeaveController.initializeBalances);
router.post('/balances/override', LeaveController.overrideBalance);
router.get('/balance', LeaveController.getLeaveBalance);
router.get('/calendar', LeaveController.getLeaveCalendar);

// Holiday routes
router.get('/holidays', LeaveController.getHolidays);
router.post('/holidays', LeaveController.createHoliday);
router.put('/holidays/:id', LeaveController.updateHoliday);
router.delete('/holidays/:id', LeaveController.deleteHoliday);

export default router;

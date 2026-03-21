import { Router } from 'express';
import { LeaveController } from '../controllers/leaveController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all routes
router.use(extractUserFromHeaders);

// Leave routes
router.get('/types', LeaveController.getLeaveTypes);
router.post('/types', LeaveController.createLeaveType);
router.post('/request', LeaveController.requestLeave);
router.get('/requests', LeaveController.getLeaveRequests);
router.post('/approve', LeaveController.approveLeave);
router.post('/reject', LeaveController.rejectLeave);
router.get('/balance', LeaveController.getLeaveBalance);
router.get('/calendar', LeaveController.getLeaveCalendar);

export default router;

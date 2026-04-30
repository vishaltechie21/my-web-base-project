import { Router } from 'express';
import { AttendanceController } from '../controllers/attendanceController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all routes
router.use(extractUserFromHeaders);

// Attendance routes
router.get('/', AttendanceController.getAttendanceRecords);
router.get('/bulk', AttendanceController.getBulkAttendanceRecords);
router.post('/check-in', AttendanceController.markAttendance);
router.post('/check-out', AttendanceController.markCheckOut);
router.get('/summary', AttendanceController.getAttendanceSummary);
router.get('/summary/range', AttendanceController.getAttendanceSummaryRange);
router.patch('/:id/status', AttendanceController.updateAttendanceStatus);
router.patch('/:id', AttendanceController.updateAttendance);

// Processed Attendance API routes (for advanced UI)
router.get('/:employeeId', AttendanceController.getProcessedAttendance);

export default router;

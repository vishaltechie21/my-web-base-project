
import { Router } from 'express';
import { AttendanceController } from '../controllers/attendanceController.js';

const router = Router();

// Processed Attendance API routes
router.get('/api/attendance/:employeeId', AttendanceController.getProcessedAttendance);

export default router;

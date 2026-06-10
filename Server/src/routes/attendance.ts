import { Router } from 'express';
import { AttendanceController } from '../controllers/attendanceController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/', authz.hrms.attendanceManage, AttendanceController.getAttendanceRecords);
router.get('/bulk', authz.hrms.attendanceManage, AttendanceController.getBulkAttendanceRecords);
router.post('/check-in', AttendanceController.markAttendance);
router.post('/check-out', AttendanceController.markCheckOut);
router.get('/summary', AttendanceController.getAttendanceSummary);
router.get('/summary/range', AttendanceController.getAttendanceSummaryRange);
router.patch('/:id/status', authz.hrms.attendanceManage, AttendanceController.updateAttendanceStatus);
router.patch('/:id', authz.hrms.attendanceManage, AttendanceController.updateAttendance);
router.get('/:employeeId', AttendanceController.getProcessedAttendance);

export default router;

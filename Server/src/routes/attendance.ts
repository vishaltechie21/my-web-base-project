import { Router } from 'express';
import { AttendanceController } from '../controllers/attendanceController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/', authz.hrms.attendanceManage, AttendanceController.getAttendanceRecords);
router.get('/bulk', authz.hrms.attendanceManage, AttendanceController.getBulkAttendanceRecords);
router.post('/check-in', authz.hrmsEmployee.access, AttendanceController.markAttendance);
router.post('/check-out', authz.hrmsEmployee.access, AttendanceController.markCheckOut);
router.get('/summary', authz.hrmsEmployee.access, AttendanceController.getAttendanceSummary);
router.get('/summary/range', authz.hrmsEmployee.access, AttendanceController.getAttendanceSummaryRange);
router.patch('/:id/status', authz.hrms.attendanceManage, AttendanceController.updateAttendanceStatus);
router.patch('/:id', authz.hrms.attendanceManage, AttendanceController.updateAttendance);
router.get('/:employeeId', authz.hrmsEmployee.access, AttendanceController.getProcessedAttendance);

export default router;

import { Router } from 'express';
import { EmployeeTimelineController } from '../controllers/employeeTimelineController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/api/employee-timeline/:employeeId', authz.hrms.employeesView, EmployeeTimelineController.getEmployeeTimelineEvents);
router.post('/api/employee-timeline', authz.hrms.createTimeline, EmployeeTimelineController.createTimelineEvent);

export default router;

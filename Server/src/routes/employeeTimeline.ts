import { Router } from 'express';
import { EmployeeTimelineController } from '../controllers/employeeTimelineController.js';

const router = Router();

// Employee Timeline API routes
router.get('/api/employee-timeline/:employeeId', EmployeeTimelineController.getEmployeeTimelineEvents);
router.post('/api/employee-timeline', EmployeeTimelineController.createTimelineEvent);

export default router;

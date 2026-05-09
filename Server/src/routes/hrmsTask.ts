import { Router } from 'express';
import { HrmsTaskController } from '../controllers/hrmsTaskController.js';

const router = Router();

// HRMS Task API routes
router.get('/api/hrms-tasks', HrmsTaskController.getTasks);
router.get('/api/hrms-tasks/:id', HrmsTaskController.getTaskById);
router.post('/api/hrms-tasks', HrmsTaskController.createTask);
router.put('/api/hrms-tasks/:id', HrmsTaskController.updateTask);
router.post('/api/hrms-tasks/mark-overdue', HrmsTaskController.markOverdue);
router.delete('/api/hrms-tasks/:id', HrmsTaskController.deleteTask);

export default router;

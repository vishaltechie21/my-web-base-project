import { Router } from 'express';
import { HrmsTaskController } from '../controllers/hrmsTaskController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/api/hrms-tasks', authz.hrmsEmployee.access, HrmsTaskController.getTasks);
router.get('/api/hrms-tasks/:id', authz.hrmsEmployee.access, HrmsTaskController.getTaskById);
router.post('/api/hrms-tasks', authz.hrms.tasksManage, HrmsTaskController.createTask);
router.put('/api/hrms-tasks/:id', authz.hrmsEmployee.access, HrmsTaskController.updateTask);
router.post('/api/hrms-tasks/mark-overdue', authz.hrms.tasksManage, HrmsTaskController.markOverdue);
router.delete('/api/hrms-tasks/:id', authz.hrms.tasksManage, HrmsTaskController.deleteTask);

export default router;

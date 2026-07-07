import { Router } from 'express';
import { TaskController } from '../controllers/taskController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.post('/', authz.tasks.create, TaskController.createTask);
router.get('/user', authz.tasks.view, TaskController.getTasksForUser);
router.get('/lead/:leadId', authz.tasks.view, TaskController.getTasksForLead);
router.get('/lead/:leadId/counts', authz.tasks.view, TaskController.getTaskCounts);
router.patch('/:taskId', authz.tasks.update, TaskController.updateTask);
router.delete('/:taskId', authz.tasks.delete, TaskController.deleteTask);

export default router;

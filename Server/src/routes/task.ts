import { Router } from 'express';
import { TaskController } from '../controllers/taskController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.post('/', TaskController.createTask);
router.get('/user', TaskController.getTasksForUser);
router.get('/lead/:leadId', TaskController.getTasksForLead);
router.get('/lead/:leadId/counts', TaskController.getTaskCounts);
router.patch('/:taskId', TaskController.updateTask);
router.delete('/:taskId', TaskController.deleteTask);

export default router;

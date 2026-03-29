import { Router } from 'express';
import { NotificationController } from '../controllers/notificationController.js';
import { verifyJWT } from '../middleware/auth.js';

const router = Router();

router.get('/', verifyJWT, NotificationController.listNotifications);
router.post('/mark-read/:id', verifyJWT, NotificationController.markAsRead);

export default router;

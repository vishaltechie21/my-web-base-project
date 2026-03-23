/**
 * Notifications Domain
 * FCM push notifications, notification distribution
 */

import { Router } from 'express';
import notificationsRouter from '../notifications.js';

const router = Router();

// Notification routes
router.use('/push', notificationsRouter);

export default router;

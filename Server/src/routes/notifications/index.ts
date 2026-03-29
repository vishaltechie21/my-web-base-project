/**
 * Notifications Domain
 * FCM push notifications, notification distribution
 */

import { Router } from 'express';
import notificationsRouter from '../notifications.js';

const router = Router();

// Notification routes
router.use('/push', notificationsRouter);

// Mobile App Notification API
import mobileNotificationsRouter from '../mobileNotifications.js';
router.use('/', mobileNotificationsRouter);

export default router;


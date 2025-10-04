import { Router } from 'express';
import { 
  handleNotificationWebhook, 
  notificationHealthCheck 
} from '../webhook/notificationWebhook.js';

const router = Router();

/**
 * POST /webhooks/notifications
 * Webhook endpoint to handle notification triggers
 */
router.post('/notifications', handleNotificationWebhook);

/**
 * GET /webhooks/notifications/health
 * Health check endpoint
 */
router.get('/notifications/health', notificationHealthCheck);

export default router;

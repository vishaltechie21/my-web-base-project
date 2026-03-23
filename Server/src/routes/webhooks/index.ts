/**
 * Webhooks Domain
 * All incoming webhook handlers for platform integrations
 */

import { Router } from 'express';
import webhooksRouter from '../webhooks.js';
import notificationWebhookRouter from '../notificationWebhook.js';

const router = Router();

// Webhook routes (these handle all incoming webhooks)
router.use('/integrations', webhooksRouter);
router.use('/notifications', notificationWebhookRouter);

export default router;

/**
 * Communication Integrations
 * WhatsApp, Email, SMS, Voice (Tata Tele, CallerDesk, AI Calling)
 */

import { Router } from 'express';
import whatsappRouter from '../../whatsapp.js';
import emailRouter from '../../email.js';
import tataTeleRouter from '../../tataTele.js';
import aiCallingRouter from '../../aiCalling.js';
import callerdeskRouter from '../../callerdesk.js';
import fcmPushRouter from '../../fcmPush.js';

const router = Router();

// Messaging
router.use('/whatsapp', whatsappRouter);
router.use('/email', emailRouter);

// Voice/Calling
router.use('/tata-tele', tataTeleRouter);
router.use('/ai-calling', aiCallingRouter);
router.use('/callerdesk', callerdeskRouter);

// Push notifications
router.use('/fcm', fcmPushRouter);

export default router;

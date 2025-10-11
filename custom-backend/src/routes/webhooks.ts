import { Router } from 'express';
import { GoogleAdsWebhook } from '../webhook/googleAdsWebhook.js';

const router = Router();

// Webhook routes
router.post('/google-ads', GoogleAdsWebhook.handleWebhook);
router.post('/google-ads/:organizationToken', GoogleAdsWebhook.handleWebhookByToken);
router.post('/test', GoogleAdsWebhook.testWebhook);

export default router;

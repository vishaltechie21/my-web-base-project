import { Router } from 'express';
import { GoogleAdsWebhook } from '../webhook/googleAdsWebhook.js';
import { TataTeleController } from '../controllers/tataTeleController.js';

const router = Router();

// Webhook routes
router.post('/google-ads', GoogleAdsWebhook.handleWebhook);
router.post('/google-ads/:organizationToken', GoogleAdsWebhook.handleWebhookByToken);
router.post('/tata-tele/:organizationToken', TataTeleController.handleWebhookByToken);
router.post('/test', GoogleAdsWebhook.testWebhook);
router.post('/tata-tele-test', TataTeleController.testWebhook);

export default router;
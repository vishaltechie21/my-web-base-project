import { Router } from 'express';
import { GoogleAdsWebhook } from '../webhook/googleAdsWebhook.js';
import { FacebookLeadAdsWebhook } from '../webhook/facebookLeadAdsWebhook.js';

const router = Router();

// Google Ads webhook routes
router.post('/google-ads', GoogleAdsWebhook.handleWebhook);
router.post('/google-ads/:organizationToken', GoogleAdsWebhook.handleWebhookByToken);
router.post('/test', GoogleAdsWebhook.testWebhook);

// Facebook Lead Ads webhook routes
router.get('/facebook-leadgen', FacebookLeadAdsWebhook.verifyWebhook);
router.post('/facebook-leadgen', FacebookLeadAdsWebhook.handleWebhook);
router.post('/facebook-leadgen/:organizationToken', FacebookLeadAdsWebhook.handleWebhookByOrganization);
router.post('/facebook-leadgen/test', FacebookLeadAdsWebhook.testWebhook);

export default router;

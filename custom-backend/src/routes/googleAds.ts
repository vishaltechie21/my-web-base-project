import { Router } from 'express';
import { GoogleAdsController } from '../controllers/googleAdsController.js';

const router = Router();

// Google Ads API routes
router.post('/fetch-accounts', GoogleAdsController.fetchAccounts);
router.post('/fetch-leads', GoogleAdsController.fetchLeads);

// Health and debug routes
router.get('/health', GoogleAdsController.healthCheck);
router.get('/debug/google-ads-config', GoogleAdsController.debugConfig);

export default router;

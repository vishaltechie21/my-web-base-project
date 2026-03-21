import { Router } from 'express';
import { FacebookLeadAdsController } from '../controllers/facebookLeadAdsController.js';
import { MetaOAuthController } from '../controllers/metaOAuthController.js';

const router = Router();

// Facebook Lead Ads API routes
router.post('/fetch-leads', FacebookLeadAdsController.fetchLeads);
router.post('/fetch-lead-forms', FacebookLeadAdsController.fetchLeadForms);
router.post('/fetch-active-forms-in-campaigns', FacebookLeadAdsController.fetchActiveFormsInCampaigns);
router.get('/health', FacebookLeadAdsController.healthCheck);

// OAuth routes
router.get('/oauth/initiate', MetaOAuthController.initiateOAuth);
router.get('/oauth/callback', MetaOAuthController.handleCallback);

export default router;

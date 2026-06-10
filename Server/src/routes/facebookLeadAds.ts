import { Router } from 'express';
import { FacebookLeadAdsController } from '../controllers/facebookLeadAdsController.js';
import { MetaOAuthController } from '../controllers/metaOAuthController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.get('/health', FacebookLeadAdsController.healthCheck);
router.get('/oauth/callback', MetaOAuthController.handleCallback);

router.post('/fetch-leads', extractUserFromHeaders, FacebookLeadAdsController.fetchLeads);
router.post('/fetch-lead-forms', extractUserFromHeaders, FacebookLeadAdsController.fetchLeadForms);
router.post(
  '/fetch-active-forms-in-campaigns',
  extractUserFromHeaders,
  FacebookLeadAdsController.fetchActiveFormsInCampaigns
);
router.get('/oauth/initiate', extractUserFromHeaders, MetaOAuthController.initiateOAuth);

export default router;

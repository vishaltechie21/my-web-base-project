import { Router } from 'express';
import { FacebookLeadAdsController } from '../controllers/facebookLeadAdsController.js';
import { MetaOAuthController } from '../controllers/metaOAuthController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.get('/health', FacebookLeadAdsController.healthCheck);
router.get('/oauth/callback', MetaOAuthController.handleCallback);

router.post('/fetch-leads', extractUserFromHeaders, authz.integrations.facebookManage, FacebookLeadAdsController.fetchLeads);
router.post('/fetch-lead-forms', extractUserFromHeaders, authz.integrations.facebookManage, FacebookLeadAdsController.fetchLeadForms);
router.post(
  '/fetch-active-forms-in-campaigns',
  extractUserFromHeaders,
  authz.integrations.facebookManage,
  FacebookLeadAdsController.fetchActiveFormsInCampaigns
);
router.get('/oauth/initiate', extractUserFromHeaders, authz.integrations.facebookView, MetaOAuthController.initiateOAuth);

export default router;

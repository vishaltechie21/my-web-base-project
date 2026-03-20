import { Router } from 'express';
import { FacebookLeadAdsController } from '../controllers/facebookLeadAdsController.js';

const router = Router();

// Facebook Lead Ads API routes
router.post('/fetch-leads', FacebookLeadAdsController.fetchLeads);
router.post('/fetch-lead-forms', FacebookLeadAdsController.fetchLeadForms);
router.post('/fetch-active-forms-in-campaigns', FacebookLeadAdsController.fetchActiveFormsInCampaigns);
router.get('/health', FacebookLeadAdsController.healthCheck);

export default router;

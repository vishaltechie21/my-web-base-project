import { Router } from 'express';
import { GoogleAdsManagementController } from '../controllers/googleAdsManagementController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Current user's linked Google Ads account (requires session headers)
router.get(
  '/account/me',
  extractUserFromHeaders,
  GoogleAdsManagementController.getMyGoogleAdsAccount
);

// Sync operations
router.post('/sync/all', GoogleAdsManagementController.syncAllData);

// Data retrieval routes (from cache)
router.get('/campaigns/:adAccountId', GoogleAdsManagementController.getCampaigns);
router.get('/campaigns/:adAccountId/:campaignId', GoogleAdsManagementController.getCampaignById);
router.get('/ad-groups/:adAccountId', GoogleAdsManagementController.getAdGroups);
router.get('/ad-groups/:adAccountId/:adGroupId', GoogleAdsManagementController.getAdGroupById);
router.get('/keywords/:adAccountId', GoogleAdsManagementController.getKeywords);
router.get('/keywords/:adAccountId/:criterionId', GoogleAdsManagementController.getKeywordById);
router.get('/ads/:adAccountId', GoogleAdsManagementController.getAds);
router.get('/ads/:adAccountId/:adId', GoogleAdsManagementController.getAdById);
router.get('/conversions/:adAccountId', GoogleAdsManagementController.getConversions);

// Report routes
router.get('/reports/search-terms', GoogleAdsManagementController.getSearchTermsReport);

export default router;

import { Router } from 'express';
import { GoogleAdsManagementController } from '../controllers/googleAdsManagementController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/account/me', authz.integrations.googleAdsView, GoogleAdsManagementController.getMyGoogleAdsAccount);
router.post('/sync/all', authz.integrations.googleAdsManage, GoogleAdsManagementController.syncAllData);

router.get('/campaigns/:adAccountId', authz.integrations.googleAdsView, GoogleAdsManagementController.getCampaigns);
router.get('/campaigns/:adAccountId/:campaignId', authz.integrations.googleAdsView, GoogleAdsManagementController.getCampaignById);
router.get('/ad-groups/:adAccountId', authz.integrations.googleAdsView, GoogleAdsManagementController.getAdGroups);
router.get('/ad-groups/:adAccountId/:adGroupId', authz.integrations.googleAdsView, GoogleAdsManagementController.getAdGroupById);
router.get('/keywords/:adAccountId', authz.integrations.googleAdsView, GoogleAdsManagementController.getKeywords);
router.get('/keywords/:adAccountId/:criterionId', authz.integrations.googleAdsView, GoogleAdsManagementController.getKeywordById);
router.get('/ads/:adAccountId', authz.integrations.googleAdsView, GoogleAdsManagementController.getAds);
router.get('/ads/:adAccountId/:adId', authz.integrations.googleAdsView, GoogleAdsManagementController.getAdById);
router.get('/conversions/:adAccountId', authz.integrations.googleAdsView, GoogleAdsManagementController.getConversions);
router.get('/reports/search-terms', authz.integrations.googleAdsView, GoogleAdsManagementController.getSearchTermsReport);

export default router;

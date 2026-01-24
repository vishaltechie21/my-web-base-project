import { Router } from 'express';
import { GoogleAdsManagementController } from '../controllers/googleAdsManagementController.js';

const router = Router();

// Sync operations
router.post('/sync/all', GoogleAdsManagementController.syncAllData);

// Data retrieval routes (from cache)
router.get('/campaigns/:adAccountId', GoogleAdsManagementController.getCampaigns);
router.get('/ad-groups/:adAccountId', GoogleAdsManagementController.getAdGroups);
router.get('/keywords/:adAccountId', GoogleAdsManagementController.getKeywords);
router.get('/ads/:adAccountId', GoogleAdsManagementController.getAds);
router.get('/conversions/:adAccountId', GoogleAdsManagementController.getConversions);

// Report routes
router.get('/reports/search-terms', GoogleAdsManagementController.getSearchTermsReport);

export default router;

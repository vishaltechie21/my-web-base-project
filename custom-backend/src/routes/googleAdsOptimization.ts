import { Router } from 'express';
import { GoogleAdsOptimizationController } from '../controllers/googleAdsOptimizationController.js';

const router = Router();

// Route to get negative keyword suggestions
router.post('/negative-suggestions', GoogleAdsOptimizationController.getNegativeKeywordSuggestions);

// Route to apply a negative keyword
router.post('/apply-negative-keyword', GoogleAdsOptimizationController.applyNegativeKeyword);

// Phase 2: Insights routes
router.post('/insights/audience', GoogleAdsOptimizationController.getAudienceInsights);
router.post('/insights/location', GoogleAdsOptimizationController.getLocationInsights);

// Phase 3: Alerts routes
router.post('/alerts', GoogleAdsOptimizationController.getAccountAlerts);

export default router;

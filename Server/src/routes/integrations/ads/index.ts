/**
 * Ad Platforms - Google Ads, Meta Ads, X Ads, etc.
 */

import { Router } from 'express';
import googleAdsRouter from '../../googleAds.js';
import googleAdsManagementRouter from '../../googleAdsManagement.js';
import googleAdsOptimizationRouter from '../../googleAdsOptimization.js';
import xAdsRouter from '../../xAds.js';
import facebookLeadAdsRouter from '../../facebookLeadAds.js';
import metaFormsRouter from '../../metaForms.js';
import metaOAuthRouter from '../../metaOAuth.js';

const router = Router();

// Google Ads
router.use('/google', googleAdsRouter);
router.use('/google/management', googleAdsManagementRouter);
router.use('/google/optimization', googleAdsOptimizationRouter);

// Meta/Facebook
router.use('/meta', metaOAuthRouter);
router.use('/meta/forms', metaFormsRouter);
router.use('/facebook-leads', facebookLeadAdsRouter);

// X/Twitter
router.use('/x', xAdsRouter);

export default router;

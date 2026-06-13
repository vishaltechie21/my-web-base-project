import express from 'express';
import { AdminAnalyticsController } from '../controllers/adminAnalyticsController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = express.Router();

router.use(extractUserFromHeaders);
router.use(authz.adminAnalytics.view);

/**
 * @route   GET /api/admin/analytics/overview
 * @desc    Get top-level platform metrics
 * @access  Private (Admin/Organization only in frontend)
 */
router.get('/overview', AdminAnalyticsController.getOverview);

/**
 * @route   GET /api/admin/analytics/cities
 * @desc    Get property counts by city
 * @access  Private
 */
router.get('/cities', AdminAnalyticsController.getCitiesActivity);

/**
 * @route   GET /api/admin/analytics/top-properties
 * @desc    Get most viewed properties
 * @access  Private
 */
router.get('/top-properties', AdminAnalyticsController.getTopProperties);
router.get('/properties/:id', AdminAnalyticsController.getPropertyById);

/**
 * @route   GET /api/admin/analytics/amenities
 * @desc    Get count of most popular amenities
 * @access  Private
 */
router.get('/amenities', AdminAnalyticsController.getPopularAmenities);
router.patch('/properties/:id/deactivate', AdminAnalyticsController.deactivateProperty);
router.delete('/properties/:id', AdminAnalyticsController.deleteProperty);
router.get('/metrics/:type', AdminAnalyticsController.getMetricDetails);

export default router;

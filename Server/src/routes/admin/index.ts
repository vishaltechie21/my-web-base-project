/**
 * Admin & System Routes
 * Platform administration, analytics, payments, utilities
 */

import { Router } from 'express';
import adminAnalyticsRouter from '../adminAnalytics.js';
import paymentsRouter from '../payments.js';
import otpRouter from '../otp.js';
import toolsRouter from '../tools.js';
import uploadRouter from '../upload.js';

const router = Router();

// Admin analytics and reporting
router.use('/analytics', adminAnalyticsRouter);

// System & Utility
router.use('/payments', paymentsRouter);
router.use('/otp', otpRouter);
router.use('/tools', toolsRouter);
router.use('/upload', uploadRouter);

export default router;

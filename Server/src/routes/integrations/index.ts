/**
 * Integrations Domain Routes
 * Ad platforms, communication channels, and external services
 */

import { Router } from 'express';
import adsRouter from './ads/index.js';
import communicationRouter from './communication/index.js';

const router = Router();

// Mount subdomain routers
router.use('/ads', adsRouter);
router.use('/communication', communicationRouter);

export default router;

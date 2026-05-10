// costume-backend/src/routes/xAds.ts
import { Router } from 'express';
import { XAdsController } from '../controllers/xAdsController.js';

const router = Router();

// Health
router.get('/health', XAdsController.healthCheck);

// OAuth2 PKCE exchange
router.post('/oauth2/token', XAdsController.exchangeToken);

// Future Ads endpoints (server-side OAuth 1.0a)
router.get('/accounts', XAdsController.fetchAccounts);
router.get('/campaigns', XAdsController.fetchCampaigns);
router.post('/leads', XAdsController.fetchLeads);

export default router;
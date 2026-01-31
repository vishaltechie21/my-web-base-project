import express from 'express';
import { handleMetaOAuthCallback, verifyTokenPermissions, saveManualConfig } from '../controllers/metaOAuthController.js';

const router = express.Router();

/* ============================
   Meta OAuth Routes
   Secure backend-only OAuth flow
============================ */

// OAuth callback endpoint - receives authorization code from Meta
router.get('/callback', handleMetaOAuthCallback);

// Optional: Verify token permissions
router.post('/verify-permissions', verifyTokenPermissions);

// Optional: Manual config save
router.post('/manual-config', saveManualConfig);

export default router;

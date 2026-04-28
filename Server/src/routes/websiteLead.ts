import { Router } from 'express';
import { WebsiteLeadController } from '../controllers/websiteLeadController.js';

const router = Router();

// Generic endpoint (for backward compatibility)
router.post('/create-website-lead', WebsiteLeadController.createWebsiteLead);

// Organization-specific endpoints
router.post('/leads/:organizationToken', WebsiteLeadController.createWebsiteLeadByToken);

export default router;
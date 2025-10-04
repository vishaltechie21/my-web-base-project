import { Router } from 'express';
import { WebsiteLeadController } from '../controllers/websiteLeadController.js';

const router = Router();

router.post('/create-website-lead', WebsiteLeadController.createWebsiteLead);


export default router;
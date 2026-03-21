import { Router } from 'express';
import { WebsiteManagementController } from '../controllers/websiteManagementController.js';

const router = Router();

// Get all websites for an organization
router.get('/websites/:organizationToken', WebsiteManagementController.getWebsites);

// Create a new website configuration
router.post('/websites/:organizationToken', WebsiteManagementController.createWebsite);

// Update an existing website configuration
router.put('/websites/:organizationToken/:websiteId', WebsiteManagementController.updateWebsite);

// Delete a website configuration
router.delete('/websites/:organizationToken/:websiteId', WebsiteManagementController.deleteWebsite);

export default router;


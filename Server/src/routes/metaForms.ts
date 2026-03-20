// routes/metaForms.ts
import { Router } from 'express';
import { MetaFormsController } from '../controllers/metaFormsController.js';

const router = Router();

// Meta Forms API routes
// IMPORTANT: Specific routes must come before dynamic routes
router.get('/forms', MetaFormsController.getForms);
router.get('/forms/with-config', MetaFormsController.getFormsWithConfig);
router.get('/forms/active', MetaFormsController.getAllActiveForms);
router.get('/forms/platform', MetaFormsController.getFormsByPlatform);
router.get('/forms/statistics', MetaFormsController.getFormStatistics);
router.post('/forms', MetaFormsController.createForm);
router.post('/forms/fetch-from-meta', MetaFormsController.fetchAndSaveActiveForms);
// Dynamic routes must come after specific routes
router.get('/forms/:formId', MetaFormsController.getFormById);
router.put('/forms/:formId', MetaFormsController.updateForm);
router.patch('/forms/:formId/status', MetaFormsController.updateFormStatus);
router.delete('/forms/:formId', MetaFormsController.deleteForm);

// Assignment rule endpoints
router.get('/forms/:formId/assignment-rule', MetaFormsController.getFormAssignmentRule);
router.post('/forms/:formId/assignment-rule', MetaFormsController.setFormAssignmentRule);

// Leads endpoint
router.get('/forms/:formId/leads', MetaFormsController.getFormLeads);
router.post('/forms/:formId/sync-leads', MetaFormsController.syncFormLeads);
router.post('/sync-all-configured/:organizationId', MetaFormsController.syncAllConfiguredLeads);
router.post('/refresh-tokens/:organizationId', MetaFormsController.validateAndRefreshTokens);
router.post('/subscribe-page', MetaFormsController.subscribePage);

// Health check
router.get('/health', MetaFormsController.healthCheck);

export default router;

// routes/metaForms.ts
import { Router } from 'express';
import { MetaFormsController } from '../controllers/metaFormsController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

const auth = extractUserFromHeaders;

router.get('/health', MetaFormsController.healthCheck);

router.get('/forms', auth, MetaFormsController.getForms);
router.get('/forms/with-config', auth, MetaFormsController.getFormsWithConfig);
router.get('/forms/active', auth, MetaFormsController.getAllActiveForms);
router.get('/forms/platform', auth, MetaFormsController.getFormsByPlatform);
router.get('/forms/statistics', auth, MetaFormsController.getFormStatistics);
router.post('/forms', auth, MetaFormsController.createForm);
router.post('/forms/fetch-from-meta', auth, MetaFormsController.fetchAndSaveActiveForms);
router.get('/forms/:formId', auth, MetaFormsController.getFormById);
router.put('/forms/:formId', auth, MetaFormsController.updateForm);
router.patch('/forms/:formId/status', auth, MetaFormsController.updateFormStatus);
router.delete('/forms/:formId', auth, MetaFormsController.deleteForm);

router.get('/forms/:formId/assignment-rule', auth, MetaFormsController.getFormAssignmentRule);
router.post('/forms/:formId/assignment-rule', auth, MetaFormsController.setFormAssignmentRule);

router.get('/forms/:formId/leads', auth, MetaFormsController.getFormLeads);
router.post('/forms/:formId/sync-leads', auth, MetaFormsController.syncFormLeads);
router.post('/sync-all/:organizationId', auth, MetaFormsController.syncAllOrganizationLeads);
router.post('/refresh-tokens/:organizationId', auth, MetaFormsController.validateAndRefreshTokens);
router.post('/subscribe-page', auth, MetaFormsController.subscribePage);

export default router;

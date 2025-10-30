// routes/metaForms.ts
import { Router } from 'express';
import { MetaFormsController } from '../controllers/metaFormsController.js';

const router = Router();

// Meta Forms API routes
router.get('/forms', MetaFormsController.getForms);
router.get('/forms/with-config', MetaFormsController.getFormsWithConfig);
router.get('/forms/active', MetaFormsController.getAllActiveForms);
router.get('/forms/platform', MetaFormsController.getFormsByPlatform);
router.get('/forms/statistics', MetaFormsController.getFormStatistics);
router.get('/forms/:formId', MetaFormsController.getFormById);
router.post('/forms', MetaFormsController.createForm);
router.post('/forms/fetch-from-meta', MetaFormsController.fetchAndSaveActiveForms);
router.put('/forms/:formId', MetaFormsController.updateForm);
router.patch('/forms/:formId/status', MetaFormsController.updateFormStatus);
router.delete('/forms/:formId', MetaFormsController.deleteForm);

// Health check
router.get('/health', MetaFormsController.healthCheck);

export default router;

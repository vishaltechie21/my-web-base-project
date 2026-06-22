import { Router } from 'express';
import { MetaFormsController } from '../controllers/metaFormsController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.get('/health', MetaFormsController.healthCheck);

router.use(extractUserFromHeaders);

router.get('/forms', authz.integrations.metaView, MetaFormsController.getForms);
router.get('/forms/with-config', authz.integrations.metaView, MetaFormsController.getFormsWithConfig);
router.get('/forms/active', authz.integrations.metaView, MetaFormsController.getAllActiveForms);
router.get('/forms/platform', authz.integrations.metaView, MetaFormsController.getFormsByPlatform);
router.get('/forms/statistics', authz.integrations.metaView, MetaFormsController.getFormStatistics);
router.post('/forms', authz.integrations.metaManage, MetaFormsController.createForm);
router.post('/forms/fetch-from-meta', authz.integrations.metaManage, MetaFormsController.fetchAndSaveActiveForms);
router.get('/forms/:formId', authz.integrations.metaView, MetaFormsController.getFormById);
router.put('/forms/:formId', authz.integrations.metaManage, MetaFormsController.updateForm);
router.patch('/forms/:formId/status', authz.integrations.metaManage, MetaFormsController.updateFormStatus);
router.delete('/forms/:formId', authz.integrations.metaManage, MetaFormsController.deleteForm);

router.get('/forms/:formId/assignment-rule', authz.integrations.metaView, MetaFormsController.getFormAssignmentRule);
router.post('/forms/:formId/assignment-rule', authz.integrations.metaManage, MetaFormsController.setFormAssignmentRule);

router.get('/forms/:formId/leads', authz.integrations.metaView, MetaFormsController.getFormLeads);
router.post('/forms/:formId/sync-leads', authz.integrations.metaManage, MetaFormsController.syncFormLeads);
router.post('/sync-all/:organizationId', authz.integrations.metaManage, MetaFormsController.syncAllOrganizationLeads);
router.post('/refresh-tokens/:organizationId', authz.integrations.metaManage, MetaFormsController.validateAndRefreshTokens);
router.post('/subscribe-page', authz.integrations.metaManage, MetaFormsController.subscribePage);

export default router;

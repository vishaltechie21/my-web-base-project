import { Router } from 'express';
import { OrgSubscriptionController } from '../controllers/orgSubscriptionController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';

const router = Router();

router.use(authenticateJWT);

const adminOnly = authorizeRole(['administrator'], { alwaysEnforce: true });
const organizationOnly = authorizeRole(['organization'], { alwaysEnforce: true });

router.get('/plans', adminOnly, OrgSubscriptionController.getPlanTemplates);
router.post('/plans', adminOnly, OrgSubscriptionController.createPlanTemplate);
router.put('/plans/:id', adminOnly, OrgSubscriptionController.updatePlanTemplate);
router.delete('/plans/:id', adminOnly, OrgSubscriptionController.deletePlanTemplate);

router.get('/addons', adminOnly, OrgSubscriptionController.getAddonModules);
router.post('/addons', adminOnly, OrgSubscriptionController.createAddonModule);
router.put('/addons/:id', adminOnly, OrgSubscriptionController.updateAddonModule);

router.get('/organizations', adminOnly, OrgSubscriptionController.getAllSubscriptions);
router.get('/organizations/:orgId', adminOnly, OrgSubscriptionController.getOrgSubscriptionDetails);
router.post('/organizations/:orgId', adminOnly, OrgSubscriptionController.createSubscription);
router.put('/organizations/:orgId', adminOnly, OrgSubscriptionController.updateSubscription);
router.post('/organizations/:orgId/addons', adminOnly, OrgSubscriptionController.addAddon);
router.delete('/organizations/:orgId/addons', adminOnly, OrgSubscriptionController.removeAddon);
router.post('/organizations/:orgId/freeze', adminOnly, OrgSubscriptionController.freezeOrganization);
router.post('/organizations/:orgId/reactivate', adminOnly, OrgSubscriptionController.reactivateOrganization);

router.get('/requests', adminOnly, OrgSubscriptionController.getRequests);
router.put('/requests/:id', adminOnly, OrgSubscriptionController.processRequest);

router.get('/my-subscription', organizationOnly, OrgSubscriptionController.getMySubscription);
router.get('/my-requests', organizationOnly, OrgSubscriptionController.getMyRequests);
router.post('/my-requests', organizationOnly, OrgSubscriptionController.createMyRequest);

export default router;

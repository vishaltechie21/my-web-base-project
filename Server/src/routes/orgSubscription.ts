import { Router } from 'express';
import { OrgSubscriptionController } from '../controllers/orgSubscriptionController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

const adminOnly = authorizeRole(['administrator'], { alwaysEnforce: true });
const organizationOnly = authorizeRole(['organization'], { alwaysEnforce: true });

router.get('/plans', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.getPlanTemplates);
router.post('/plans', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.createPlanTemplate);
router.put('/plans/:id', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.updatePlanTemplate);
router.delete('/plans/:id', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.deletePlanTemplate);

router.get('/addons', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.getAddonModules);
router.post('/addons', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.createAddonModule);
router.put('/addons/:id', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.updateAddonModule);

router.get('/organizations', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.getAllSubscriptions);
router.get('/organizations/:orgId', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.getOrgSubscriptionDetails);
router.post('/organizations/:orgId', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.createSubscription);
router.put('/organizations/:orgId', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.updateSubscription);
router.post('/organizations/:orgId/addons', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.addAddon);
router.delete('/organizations/:orgId/addons', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.removeAddon);
router.post('/organizations/:orgId/freeze', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.freezeOrganization);
router.post('/organizations/:orgId/reactivate', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.reactivateOrganization);

router.get('/requests', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.getRequests);
router.put('/requests/:id', adminOnly, authz.subscriptions.adminManage, OrgSubscriptionController.processRequest);

router.get('/my-subscription', organizationOnly, OrgSubscriptionController.getMySubscription);
router.get('/my-requests', organizationOnly, OrgSubscriptionController.getMyRequests);
router.post('/my-requests', organizationOnly, OrgSubscriptionController.createMyRequest);

export default router;

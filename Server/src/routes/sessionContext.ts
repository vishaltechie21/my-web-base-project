import { Router } from 'express';
import { SessionContextController } from '../controllers/sessionContextController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();
router.use(extractUserFromHeaders);

router.get('/organizations/count', SessionContextController.getOrganizationsCount);
router.get('/organizations/list', SessionContextController.listOrganizations);
router.get('/organization/:organizationId/permissions', SessionContextController.getOrganizationPermissions);
router.get('/organization/:organizationId/features', SessionContextController.getOrganizationFeatures);
router.get('/organization/:organizationId', SessionContextController.getOrganizationProfile);

export default router;

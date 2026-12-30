import { Router } from 'express';
import { UserController } from '../controllers/userController.js';
import { OrganizationAdminController } from '../controllers/organizationAdminController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.get('/check-email', UserController.checkEmailAvailability);

router.use(authenticateJWT);

const administratorOnly = authorizeRole(['administrator'], { alwaysEnforce: true });

router.get('/organizations', administratorOnly, OrganizationAdminController.list);
router.post('/organizations', administratorOnly, UserController.createOrganization);
router.put('/organizations/:id', administratorOnly, OrganizationAdminController.updateDetails);
router.put('/organizations/:id/access', administratorOnly, OrganizationAdminController.updateAccess);
router.post('/organizations/:id/token', administratorOnly, OrganizationAdminController.createToken);
router.post(
  '/managers',
  authorizeRole(['administrator', 'organization', 'manager', 'hr', 'other']),
  authz.users.addManagers,
  UserController.createManager
);
router.post(
  '/agents',
  authorizeRole(['administrator', 'organization', 'manager']),
  authz.users.addAgents,
  UserController.createAgent
);
router.get('/agents', authz.users.view, UserController.listAgents);

router.get('/permissions/:role', authz.users.view, UserController.getRolePermissions);
router.put('/permissions/:role', authorizeRole(['organization', 'administrator']), authz.users.update, UserController.updateRolePermissions);

router.get('/profile/:id', authz.hrms.employeesView, UserController.getEmployeeProfile);
router.put('/profile/:id', authz.users.updateProfile, UserController.updateEmployeeProfile);
router.post(
  '/transfer',
  authorizeRole(['administrator', 'organization', 'manager']),
  authz.users.transfer,
  UserController.transferUsers
);
router.post(
  '/:id/delete-and-transfer',
  authorizeRole(['administrator', 'organization', 'manager']),
  UserController.deleteAndTransferUser
);
router.delete(
  '/:id',
  authorizeRole(['administrator', 'organization', 'manager']),
  UserController.deleteUser
);
router.get('/hierarchy-visibility', authorizeRole(['administrator', 'organization']), UserController.listHierarchyVisibilityGrants);
router.post('/hierarchy-visibility', authorizeRole(['administrator', 'organization']), UserController.createHierarchyVisibilityGrant);
router.delete('/hierarchy-visibility/:grantId', authorizeRole(['administrator', 'organization']), UserController.deleteHierarchyVisibilityGrant);
router.get('/hierarchy/:id', authz.hrms.employeesView, UserController.getEmployeeHierarchy);
router.get('/departments', authz.hrms.employeesView, UserController.getDepartments);
router.get('/designations', authz.hrms.employeesView, UserController.getDesignations);
router.get('/me', UserController.getCurrentUserProfile);
router.get('/my-team', UserController.getMyTeam);
router.get('/:id', UserController.getUserById);
router.get('/', UserController.listUsers);
router.post(
  '/',
  authorizeRole(['administrator', 'organization', 'hr']),
  authz.users.create,
  UserController.createUser
);

export default router;

import { Router } from 'express';
import { UserController } from '../controllers/userController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

// Public routes (no auth required)
router.get('/check-email', UserController.checkEmailAvailability);

// Apply auth middleware to all routes below this line
router.use(authenticateJWT);

// User management routes
router.post(
  '/organizations',
  authorizeRole(['administrator']),
  UserController.createOrganization
);
router.post(
  '/managers',
  authorizeRole(['administrator', 'organization']),
  authz.users.addManagers,
  UserController.createManager
);
router.post(
  '/agents',
  authorizeRole(['administrator', 'organization', 'manager']),
  authz.users.addAgents,
  UserController.createAgent
);
router.get('/agents', UserController.listAgents);

// Permission management routes
router.get('/permissions/:role', UserController.getRolePermissions);
router.put('/permissions/:role', authorizeRole(['organization', 'administrator']), UserController.updateRolePermissions);

// Employee/HRMS routes
router.get('/profile/:id', UserController.getEmployeeProfile);
router.put('/profile/:id', authz.users.update, UserController.updateEmployeeProfile);
router.get('/hierarchy/:id', UserController.getEmployeeHierarchy);
router.get('/departments', UserController.getDepartments);
router.get('/designations', UserController.getDesignations);
router.get('/:id', UserController.getUserById);
router.get('/', authz.users.view, UserController.listUsers);
router.post(
  '/',
  authorizeRole(['administrator', 'organization', 'hr']),
  authz.users.create,
  UserController.createUser
);

export default router;
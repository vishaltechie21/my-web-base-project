import { Router } from 'express';
import { UserController } from '../controllers/userController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import { authorize } from '../authorization/middleware/authorize.js';

const router = Router();

// Public routes (no auth required)
router.get('/check-email', UserController.checkEmailAvailability);

// Apply auth middleware to all routes below this line
router.use(authenticateJWT);

// User management routes
router.post(
  '/organizations',
  authorizeRole(['administrator']),
  authorize('users', 'create_organization'),
  UserController.createOrganization
);
router.post(
  '/managers',
  authorizeRole(['administrator', 'organization']),
  authorize('users', 'add_managers'),
  UserController.createManager
);
router.post(
  '/agents',
  authorizeRole(['administrator', 'organization', 'manager']),
  authorize('users', 'add_agents'),
  UserController.createAgent
);
router.get('/agents', UserController.listAgents);

// Permission management routes
router.get('/permissions/:role', UserController.getRolePermissions);
router.put('/permissions/:role', authorizeRole(['organization', 'administrator']), UserController.updateRolePermissions);

// Employee/HRMS routes
router.get('/profile/:id', UserController.getEmployeeProfile);
router.put('/profile/:id', UserController.updateEmployeeProfile);
router.get('/hierarchy/:id', UserController.getEmployeeHierarchy);
router.get('/departments', UserController.getDepartments);
router.get('/designations', UserController.getDesignations);
router.get('/:id', UserController.getUserById);
router.get('/', UserController.listUsers);
router.post(
  '/',
  authorizeRole(['administrator', 'organization', 'hr']),
  UserController.createUser
);

export default router;
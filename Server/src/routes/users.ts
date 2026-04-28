import { Router } from 'express';
import { UserController } from '../controllers/userController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';

const router = Router();

// Public routes (no auth required)
router.get('/check-email', UserController.checkEmailAvailability);

// Apply auth middleware to all routes below this line
router.use(authenticateJWT);

// User management routes
router.post('/organizations', authorizeRole(['administrator']), UserController.createOrganization);
router.post('/managers', authorizeRole(['administrator', 'organization']), UserController.createManager);
router.post('/agents', authorizeRole(['administrator', 'organization', 'manager']), UserController.createAgent);
router.get('/agents', UserController.listAgents);

// Employee/HRMS routes
router.get('/profile/:id', UserController.getEmployeeProfile);
router.put('/profile/:id', UserController.updateEmployeeProfile);
router.get('/hierarchy/:id', UserController.getEmployeeHierarchy);
router.get('/departments', UserController.getDepartments);
router.get('/designations', UserController.getDesignations);
router.get('/:id', UserController.getUserById);
router.get('/', UserController.listUsers);

export default router;
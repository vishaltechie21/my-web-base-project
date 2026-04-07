import { Router } from 'express';
import { UserController } from '../controllers/userController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all routes
router.use(extractUserFromHeaders);

// User management routes
router.post('/organizations', UserController.createOrganization);
router.post('/managers', UserController.createManager);
router.post('/agents', UserController.createAgent);
router.get('/agents', UserController.listAgents);
router.get('/check-email', UserController.checkEmailAvailability);

export default router;
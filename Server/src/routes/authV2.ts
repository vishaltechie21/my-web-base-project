import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { AuthV2Controller } from '../controllers/authV2Controller.js';

const router = Router();

router.use(authenticateJWT);

router.get('/permissions', AuthV2Controller.getPermissions);

export default router;

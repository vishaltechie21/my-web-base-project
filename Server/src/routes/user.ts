import { Router } from 'express';
import { UserController } from '../controllers/userController.js';
import { protect } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.put('/callerdesk-member-id', protect, authz.calling.deskView, UserController.updateCallerdeskMemberId);

export default router;

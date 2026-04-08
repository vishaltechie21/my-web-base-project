import { Router } from 'express';
import { UserController } from '../controllers/userController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.put('/callerdesk-member-id', protect, UserController.updateCallerdeskMemberId);

export default router;

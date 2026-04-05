import { Router } from 'express';
import { UserController } from '../controllers/userController';
import { protect } from '../middleware/auth';

const router = Router();

router.put('/callerdesk-member-id', protect, UserController.updateCallerdeskMemberId);

export default router;

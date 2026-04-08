import { Router } from 'express';
import { getCallLogStats } from '../controllers/callLogController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.get('/stats', protect, getCallLogStats);

export default router;

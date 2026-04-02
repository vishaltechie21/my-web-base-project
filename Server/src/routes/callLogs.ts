import { Router } from 'express';
import { getCallLogStats } from '../controllers/callLogController';
import { protect } from '../middleware/auth';

const router = Router();

router.get('/stats', protect, getCallLogStats);

export default router;

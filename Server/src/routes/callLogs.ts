import { Router } from 'express';
import { CallLogController } from '../controllers/callLogController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.get('/', protect, CallLogController.listCallLogs);
router.get('/stats', protect, CallLogController.getCallLogStats);
router.get('/:id/recording', protect, CallLogController.proxyRecording);

export default router;

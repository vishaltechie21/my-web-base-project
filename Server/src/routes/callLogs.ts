import { Router } from 'express';
import { CallLogController } from '../controllers/callLogController.js';
import { protect } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.get('/', protect, authz.calling.historyView, CallLogController.listCallLogs);
router.get('/stats', protect, authz.calling.historyView, CallLogController.getCallLogStats);
router.get('/:id/recording', protect, authz.calling.historyView, CallLogController.proxyRecording);

export default router;

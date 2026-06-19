import { Router } from 'express';
import { NoticeController } from '../controllers/noticeController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/api/notices/active/:organizationId', authz.notices.view, NoticeController.getActiveNotices);
router.get('/api/notices/all/:organizationId', authz.notices.manage, NoticeController.getAllNotices);
router.post('/api/notices', authz.notices.manage, NoticeController.createNotice);
router.put('/api/notices/:id', authz.notices.manage, NoticeController.updateNotice);
router.delete('/api/notices/:id', authz.notices.manage, NoticeController.deleteNotice);

export default router;

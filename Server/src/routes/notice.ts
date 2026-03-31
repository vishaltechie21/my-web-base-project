import { Router } from 'express';
import { NoticeController } from '../controllers/noticeController.js';

const router = Router();

// Notice API routes
router.get('/api/notices/active/:organizationId', NoticeController.getActiveNotices);
router.get('/api/notices/all/:organizationId', NoticeController.getAllNotices);
router.post('/api/notices', NoticeController.createNotice);
router.put('/api/notices/:id', NoticeController.updateNotice);
router.delete('/api/notices/:id', NoticeController.deleteNotice);

export default router;

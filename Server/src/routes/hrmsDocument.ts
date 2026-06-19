import { Router } from 'express';
import { HrmsDocumentController } from '../controllers/hrmsDocumentController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.post('/api/hrms-documents', authz.hrms.documentsManage, HrmsDocumentController.createDocument);
router.get('/api/hrms-documents', authz.hrms.documentsManage, HrmsDocumentController.getDocuments);
router.delete('/api/hrms-documents/:id', authz.hrms.documentsManage, HrmsDocumentController.deleteDocument);
router.get('/api/hrms-documents/expiring', authz.hrms.documentsManage, HrmsDocumentController.getExpiringDocuments);

export default router;

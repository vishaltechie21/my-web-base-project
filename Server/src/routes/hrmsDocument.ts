import { Router } from 'express';
import { HrmsDocumentController } from '../controllers/hrmsDocumentController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

// Employees can upload, list, and delete their own documents;
// controller strictly enforces self-only scope without manage_documents.
router.post('/api/hrms-documents', authz.hrmsEmployee.access, HrmsDocumentController.createDocument);
router.get('/api/hrms-documents', authz.hrmsEmployee.access, HrmsDocumentController.getDocuments);
router.delete('/api/hrms-documents/:id', authz.hrmsEmployee.access, HrmsDocumentController.deleteDocument);
router.get('/api/hrms-documents/expiring', authz.hrms.documentsManage, HrmsDocumentController.getExpiringDocuments);

export default router;

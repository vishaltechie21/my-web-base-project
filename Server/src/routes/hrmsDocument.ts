import { Router } from 'express';
import { HrmsDocumentController } from '../controllers/hrmsDocumentController.js';

const router = Router();

// Document API routes
router.post('/api/hrms-documents', HrmsDocumentController.createDocument);
router.get('/api/hrms-documents', HrmsDocumentController.getDocuments);
router.delete('/api/hrms-documents/:id', HrmsDocumentController.deleteDocument);
router.get('/api/hrms-documents/expiring', HrmsDocumentController.getExpiringDocuments);

export default router;

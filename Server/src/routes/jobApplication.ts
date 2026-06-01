import { Router } from 'express';
import multer from 'multer';
import { JobApplicationController } from '../controllers/jobApplicationController.js';
import { ResumeUploadController } from '../controllers/resumeUploadController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Memory storage for resume uploads (we need buffer access for parsing)
const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB per file
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, DOC, and DOCX files are allowed'));
    }
  },
});

// Auth required for all routes
router.use(extractUserFromHeaders);

// Dashboard stats (must be before /:id)
router.get('/dashboard-stats', JobApplicationController.getDashboardStats);

// List
router.get('/list', JobApplicationController.getList);

// Seed default recruitment stages
router.post('/seed-stages', JobApplicationController.seedStages);

// Upload resumes to create applications (must be before /:id)
router.post('/upload-resumes', resumeUpload.array('resumes', 10), ResumeUploadController.createFromResumes);

// Upload a single resume file and get back the URL (must be before /:id)
router.post('/upload-resume-file', resumeUpload.single('resume'), ResumeUploadController.uploadSingleResume);

// Create a single application manually (must be before /:id)
router.post('/create', JobApplicationController.create);

// Single application (must be after static routes)
router.get('/:id', JobApplicationController.getById);

// Update application details
router.put('/:id', JobApplicationController.updateDetails);

// Update status
router.put('/:id/status', JobApplicationController.updateStatus);

// Reassign
router.post('/:id/reassign', JobApplicationController.reassign);

export default router;

import { Router } from 'express';
import multer from 'multer';
import { JobApplicationController } from '../controllers/jobApplicationController.js';
import { ResumeUploadController } from '../controllers/resumeUploadController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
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

router.use(extractUserFromHeaders);
router.use(authz.hrms.recruitmentManage);

router.get('/dashboard-stats', JobApplicationController.getDashboardStats);
router.get('/list', JobApplicationController.getList);
router.post('/seed-stages', JobApplicationController.seedStages);
router.post('/upload-resumes', resumeUpload.array('resumes', 10), ResumeUploadController.createFromResumes);
router.post('/upload-resume-file', resumeUpload.single('resume'), ResumeUploadController.uploadSingleResume);
router.post('/create', JobApplicationController.create);
router.get('/:id', JobApplicationController.getById);
router.put('/:id', JobApplicationController.updateDetails);
router.put('/:id/status', JobApplicationController.updateStatus);
router.post('/:id/reassign', JobApplicationController.reassign);

export default router;

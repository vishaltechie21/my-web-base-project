import { Router } from 'express';
import { OnboardingController } from '../controllers/onboardingController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import multer from 'multer';
import type { RequestHandler } from 'express';

const router = Router();

// Apply auth middleware to all routes
router.use(authenticateJWT);

// Configure multer for file uploads (resume)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept PDF and DOC files
    const allowedMimes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF and DOC files are allowed.'));
    }
  }
});

const resumeUpload = upload.single('resume') as unknown as RequestHandler;

// Onboarding routes
router.post('/create', resumeUpload, OnboardingController.createOnboarding);
router.get('/list', OnboardingController.getOnboardingList);
// Static GET paths must be registered before /:id
router.get('/dashboard-stats', OnboardingController.getDashboardStats);
router.get('/my-status', OnboardingController.getMyOnboardingStatus);
router.get('/has-default-checklist', OnboardingController.hasDefaultChecklist);
router.get('/:id', OnboardingController.getOnboardingById);
router.post('/start', OnboardingController.startOnboarding);
router.post('/approve', OnboardingController.approveOnboarding);
router.post('/reject', OnboardingController.rejectOnboarding);
router.post('/complete-checklist-item', OnboardingController.completeChecklistItem);
router.post('/reset-password', OnboardingController.resetPassword);

// Checklist routes
router.get('/checklists/:organizationId', OnboardingController.getChecklists);
router.post('/checklists', OnboardingController.createChecklist);
router.put('/checklists/:id', OnboardingController.updateChecklist);
router.delete('/checklists/:id', OnboardingController.deleteChecklist);
router.patch('/checklists/:id/default', OnboardingController.setDefaultChecklist);

export default router;


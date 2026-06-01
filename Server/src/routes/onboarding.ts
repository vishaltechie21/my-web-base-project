import { Router } from 'express';
import { OnboardingController } from '../controllers/onboardingController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import multer from 'multer';
import type { RequestHandler } from 'express';

const router = Router();

// Apply auth middleware to all routes
router.use(authenticateJWT);

import { upload } from '../middleware/upload.js';

const resumeUpload = upload.single('resume') as unknown as RequestHandler;

// Onboarding routes
router.post('/create', resumeUpload, OnboardingController.createOnboarding);
router.get('/list', OnboardingController.getOnboardingList);
// Static GET paths must be registered before /:id
router.get('/dashboard-stats', OnboardingController.getDashboardStats);
router.get('/my-status', OnboardingController.getMyOnboardingStatus);
router.get('/has-default-checklist', OnboardingController.hasDefaultChecklist);
router.get('/:id', OnboardingController.getOnboardingById);
router.delete('/:id', OnboardingController.deleteOnboarding);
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


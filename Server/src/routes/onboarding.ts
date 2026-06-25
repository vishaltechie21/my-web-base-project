import { Router } from 'express';
import { OnboardingController } from '../controllers/onboardingController.js';
import { authenticateJWT } from '../middleware/auth.js';
import type { RequestHandler } from 'express';
import { upload } from '../middleware/upload.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

const resumeUpload = upload.single('resume') as unknown as RequestHandler;

router.post('/create', resumeUpload, OnboardingController.createOnboarding);
router.get('/list', authz.hrms.onboardingManage, OnboardingController.getOnboardingList);
router.get('/dashboard-stats', authz.hrms.onboardingManage, OnboardingController.getDashboardStats);
router.get('/my-status', OnboardingController.getMyOnboardingStatus);
router.get('/has-default-checklist', authz.hrms.onboardingManage, OnboardingController.hasDefaultChecklist);
router.get('/:id', authz.hrms.onboardingManage, OnboardingController.getOnboardingById);
router.delete('/:id', authz.hrms.onboardingManage, OnboardingController.deleteOnboarding);
router.post('/start', authz.hrms.onboardingManage, OnboardingController.startOnboarding);
router.post('/approve', authz.hrms.onboardingManage, OnboardingController.approveOnboarding);
router.post('/reject', authz.hrms.onboardingManage, OnboardingController.rejectOnboarding);
router.post('/complete-checklist-item', OnboardingController.completeChecklistItem);
router.post('/reset-password', authz.hrms.changeTeamPassword, OnboardingController.resetPassword);

router.get('/checklists/:organizationId', authz.hrms.onboardingManage, OnboardingController.getChecklists);
router.post('/checklists', authz.hrms.onboardingManage, OnboardingController.createChecklist);
router.put('/checklists/:id', authz.hrms.onboardingManage, OnboardingController.updateChecklist);
router.delete('/checklists/:id', authz.hrms.onboardingManage, OnboardingController.deleteChecklist);
router.patch('/checklists/:id/default', authz.hrms.onboardingManage, OnboardingController.setDefaultChecklist);

export default router;

import { Router } from 'express';
import { RecruitmentController } from '../controllers/recruitmentController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Auth required for all routes
router.use(extractUserFromHeaders);

// Dashboard stats (must be before /:id)
router.get('/dashboard-stats', RecruitmentController.getDashboardStats);

// List
router.get('/list', RecruitmentController.getList);

// Stage configs
router.get('/stages/:organizationId', RecruitmentController.getStageConfigs);
router.post('/stages', RecruitmentController.createStageConfig);
router.put('/stages/:id', RecruitmentController.updateStageConfig);

// Single application (must be after static routes)
router.get('/:id', RecruitmentController.getById);

// Stage update
router.put('/:id/stage', RecruitmentController.updateStage);

// Reject
router.post('/:id/reject', RecruitmentController.reject);

// Reassign
router.post('/:id/reassign', RecruitmentController.reassign);

export default router;

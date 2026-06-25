import { Router } from 'express';
import { RecruitmentController } from '../controllers/recruitmentController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/dashboard-stats', authz.hrms.recruitmentManage, RecruitmentController.getDashboardStats);
router.get('/list', authz.hrms.recruitmentManage, RecruitmentController.getList);
router.get('/stages/:organizationId', authz.hrms.recruitmentManage, RecruitmentController.getStageConfigs);
router.post('/stages', authz.hrms.recruitmentManage, RecruitmentController.createStageConfig);
router.put('/stages/:id', authz.hrms.recruitmentManage, RecruitmentController.updateStageConfig);
router.get('/:id', authz.hrms.recruitmentManage, RecruitmentController.getById);
router.put('/:id/stage', authz.hrms.recruitmentManage, RecruitmentController.updateStage);
router.post('/:id/reject', authz.hrms.recruitmentManage, RecruitmentController.reject);
router.post('/:id/reassign', authz.hrms.recruitmentManage, RecruitmentController.reassign);

export default router;

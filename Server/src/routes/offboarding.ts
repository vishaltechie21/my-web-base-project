import { Router } from 'express';
import { OffboardingController } from '../controllers/offboardingController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.post('/create', authz.hrms.offboardingManage, OffboardingController.create);
router.post('/start', authz.hrms.offboardingManage, OffboardingController.start);
router.post('/complete-item', authz.hrms.offboardingManage, OffboardingController.completeChecklistItem);
router.post('/finalize', authz.hrms.offboardingManage, OffboardingController.finalize);
router.post('/reject', authz.hrms.offboardingManage, OffboardingController.reject);

router.get('/list', authz.hrms.offboardingManage, OffboardingController.list);
router.get('/my', authz.hrmsEmployee.access, OffboardingController.getMyOffboarding);
router.get('/:id', authz.hrms.offboardingManage, OffboardingController.getById);

router.get('/checklists/:organizationId', authz.hrms.offboardingManage, OffboardingController.getChecklists);
router.post('/checklists', authz.hrms.offboardingManage, OffboardingController.createChecklist);
router.put('/checklists/:id', authz.hrms.offboardingManage, OffboardingController.updateChecklist);
router.delete('/checklists/:id', authz.hrms.offboardingManage, OffboardingController.deleteChecklist);
router.patch('/checklists/:id/default', authz.hrms.offboardingManage, OffboardingController.setDefaultChecklist);

export default router;

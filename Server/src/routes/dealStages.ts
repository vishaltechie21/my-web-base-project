import { Router } from 'express';
import { DealStageController } from '../controllers/dealStageController.js';
import { authz } from '../authorization/routeAuthorizers.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

// The names of the stages are on every deal, so everyone in the company may read them.
router.get('/:organizationId', DealStageController.get);
router.put('/:organizationId', authz.orgLeadStatus.manage, DealStageController.put);

export default router;

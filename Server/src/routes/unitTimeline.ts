import { Router } from 'express';
import { UnitTimelineController } from '../controllers/unitTimelineController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

router.get('/', authz.units.view, UnitTimelineController.getUnitTimelineEvents);
router.post('/', authz.units.timelineManage, UnitTimelineController.createUnitTimelineEvent);
router.patch('/:id', authz.units.timelineManage, UnitTimelineController.updateUnitTimelineEvent);
router.delete('/:id', authz.units.timelineManage, UnitTimelineController.deleteUnitTimelineEvent);

export default router;

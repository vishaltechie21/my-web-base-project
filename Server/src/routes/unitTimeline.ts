import { Router } from 'express';
import { UnitTimelineController } from '../controllers/unitTimelineController.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all routes
router.use(authenticateJWT);

router.get('/', UnitTimelineController.getUnitTimelineEvents);
router.post('/', UnitTimelineController.createUnitTimelineEvent);
router.patch('/:id', UnitTimelineController.updateUnitTimelineEvent);
router.delete('/:id', UnitTimelineController.deleteUnitTimelineEvent);

export default router;

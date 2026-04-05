import { Router } from 'express';
import { findPlotId } from '../controllers/plotController';
import { protect } from '../middleware/auth';

const router = Router();

router.get('/find-id', protect, findPlotId);

export default router;

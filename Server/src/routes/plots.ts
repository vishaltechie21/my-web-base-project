import { Router } from 'express';
import { findPlotId } from '../controllers/plotController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.get('/find-id', protect, findPlotId);

export default router;

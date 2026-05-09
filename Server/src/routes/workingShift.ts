import { Router } from 'express';
import { ShiftController } from '../controllers/shiftController.js';

const router = Router();

router.get('/api/working-shifts/:organizationId', ShiftController.getShifts);
router.get('/api/working-shifts/shift/:id', ShiftController.getShiftById);
router.post('/api/working-shifts', ShiftController.createShift);
router.put('/api/working-shifts/:id', ShiftController.updateShift);
router.delete('/api/working-shifts/:id', ShiftController.deleteShift);
router.post('/api/working-shifts/assign', ShiftController.assignShift);

export default router;

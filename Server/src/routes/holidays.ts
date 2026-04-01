import { Router } from 'express';
import { HolidayController } from '../controllers/holidayController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/', HolidayController.getHolidays);
router.post('/', HolidayController.createHoliday);
router.put('/:id', HolidayController.updateHoliday);
router.delete('/:id', HolidayController.deleteHoliday);

export default router;
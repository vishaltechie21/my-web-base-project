import { Router } from 'express';
import { HospitalAppointmentController } from '../controllers/hospitalAppointmentController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/**
 * Hospital Management (HMS) — appointment routes.
 * Mount at: /api/hospital/appointments
 */
const router = Router();

router.use(authenticateJWT);

router.get('/', authz.hospital.appointmentsView, HospitalAppointmentController.listAppointments);
router.post('/', authz.hospital.appointmentsCreate, HospitalAppointmentController.createAppointment);

// Declared before /:id so "today" is never read as an appointment id.
router.get('/today', authz.hospital.appointmentsView, HospitalAppointmentController.listTodayQueue);

router.post('/:id/status', authz.hospital.appointmentsUpdate, HospitalAppointmentController.changeStatus);
router.post('/:id/reschedule', authz.hospital.appointmentsUpdate, HospitalAppointmentController.rescheduleAppointment);
router.post('/:id/cancel', authz.hospital.appointmentsCancel, HospitalAppointmentController.cancelAppointment);

router.get('/:id', authz.hospital.appointmentsView, HospitalAppointmentController.getAppointmentById);
router.put('/:id', authz.hospital.appointmentsUpdate, HospitalAppointmentController.updateAppointment);

export default router;

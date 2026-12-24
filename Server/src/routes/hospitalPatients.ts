import { Router } from 'express';
import { HospitalPatientController } from '../controllers/hospitalPatientController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/**
 * Hospital Management (HMS) — patient routes.
 * Mount at: /api/hospital/patients
 */
const router = Router();

router.use(authenticateJWT);

// Contact routes are declared before the /:id routes so the literal "contacts"
// segment can never be read as a patient id.
router.put('/contacts/:contactId', authz.hospital.patientsUpdate, HospitalPatientController.updateContact);
router.delete('/contacts/:contactId', authz.hospital.patientsUpdate, HospitalPatientController.deleteContact);

router.get('/', authz.hospital.patientsView, HospitalPatientController.listPatients);
router.post('/', authz.hospital.patientsCreate, HospitalPatientController.createPatient);

router.get('/:id/history', authz.hospital.patientsMedicalHistory, HospitalPatientController.getMedicalHistory);
router.post('/:id/contacts', authz.hospital.patientsUpdate, HospitalPatientController.addContact);

router.get('/:id', authz.hospital.patientsView, HospitalPatientController.getPatientById);
router.put('/:id', authz.hospital.patientsUpdate, HospitalPatientController.updatePatient);
router.delete('/:id', authz.hospital.patientsDelete, HospitalPatientController.deactivatePatient);

export default router;

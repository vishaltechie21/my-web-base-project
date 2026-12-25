import { Router } from 'express';
import { HospitalStaffController } from '../controllers/hospitalStaffController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/** Mount path: /api/hospital/staff */
const router = Router();

router.use(authenticateJWT, authz.hospital.staffManage);

router.get('/roles', HospitalStaffController.roles);
router.get('/', HospitalStaffController.list);
router.post('/', HospitalStaffController.create);
router.put('/:id', HospitalStaffController.update);
router.post('/:id/password', HospitalStaffController.resetPassword);

export default router;

import { Router } from 'express';
import { HospitalDepartmentController } from '../controllers/hospitalDepartmentController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

/** Mount path: /api/hospital/departments */
const router = Router();

router.use(authenticateJWT);

router.get('/', authz.hospital.departmentsView, HospitalDepartmentController.list);
router.get('/:id', authz.hospital.departmentsView, HospitalDepartmentController.getById);

router.post('/', authz.hospital.departmentsManage, HospitalDepartmentController.create);
router.put('/:id', authz.hospital.departmentsManage, HospitalDepartmentController.update);
// Soft delete: sets is_active = false, refused with 409 when upcoming
// appointments still reference the department.
router.delete('/:id', authz.hospital.departmentsManage, HospitalDepartmentController.deactivate);

export default router;

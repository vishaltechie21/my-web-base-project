import { Router } from 'express';
import { DepartmentController } from '../controllers/departmentController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

router.get('/', authz.hrms.departmentsView, DepartmentController.listDepartments);
router.post('/', authorizeRole(['administrator', 'organization', 'hr']), authz.hrms.departmentsManage, DepartmentController.createDepartment);
router.put('/:id', authorizeRole(['administrator', 'organization', 'hr']), authz.hrms.departmentsManage, DepartmentController.updateDepartment);
router.delete('/:id', authorizeRole(['administrator', 'organization', 'hr']), authz.hrms.departmentsManage, DepartmentController.deleteDepartment);
router.post('/:id/members', authorizeRole(['administrator', 'organization', 'hr']), authz.hrms.departmentsManage, DepartmentController.addMembers);

export default router;

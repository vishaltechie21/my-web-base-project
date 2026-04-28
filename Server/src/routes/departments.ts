import { Router } from 'express';
import { DepartmentController } from '../controllers/departmentController.js';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all routes
router.use(authenticateJWT);

router.get('/', DepartmentController.listDepartments);
router.post('/', authorizeRole(['administrator', 'organization']), DepartmentController.createDepartment);
router.put('/:id', authorizeRole(['administrator', 'organization']), DepartmentController.updateDepartment);
router.delete('/:id', authorizeRole(['administrator', 'organization']), DepartmentController.deleteDepartment);

export default router;

import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';
import { HospitalStaffService } from '../services/hospitalStaffService.js';
import { createStaffRouter } from './moduleStaff.js';

/** Mount path: /api/hospital/staff */
const router = Router();

router.use(authenticateJWT, authz.hospital.staffManage, createStaffRouter(HospitalStaffService));

export default router;

import { Router } from 'express';
import { LeadController } from '../controllers/leadController.js';
import { verifyJWT } from '../middleware/auth.js';

const router = Router();

router.get('/', verifyJWT, LeadController.listLeads);

export default router;

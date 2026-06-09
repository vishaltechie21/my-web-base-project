import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { MigrationAdminController } from '../controllers/migrationAdminController.js';

const router = Router();

router.use(authenticateJWT);

router.post('/run', MigrationAdminController.runDataMigration);
router.get('/parity', MigrationAdminController.runParity);

export default router;

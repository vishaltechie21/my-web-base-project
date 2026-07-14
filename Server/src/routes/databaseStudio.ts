import { Router } from 'express';
import { DatabaseStudioController } from '../controllers/databaseStudioController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Secure routes with JWT user headers extractor
router.use(extractUserFromHeaders);

router.get('/metadata', DatabaseStudioController.getMetadata);
router.get('/table/:tableName/schema', DatabaseStudioController.getTableSchema);
router.post('/table/:tableName/data', DatabaseStudioController.getTableData);
router.post('/query', DatabaseStudioController.executeQuery);

export default router;

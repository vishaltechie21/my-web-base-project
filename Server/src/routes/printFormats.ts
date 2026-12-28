import { Router } from 'express';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import { PrintFormatController } from '../controllers/printFormatController.js';

const router = Router();
const administratorOnly = authorizeRole(['administrator'], { alwaysEnforce: true });

router.use(authenticateJWT);

// Anyone signed in may read their own organization's format, because anyone may print.
router.get('/', PrintFormatController.get);
router.put('/:documentKey', administratorOnly, PrintFormatController.save);
router.delete('/:documentKey', administratorOnly, PrintFormatController.reset);

export default router;

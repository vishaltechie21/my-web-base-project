import { Router } from 'express';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { DealsBoardController } from '../controllers/dealsBoardController.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();
router.use(extractUserFromHeaders);

router.get('/', authz.deals.view, DealsBoardController.list);
router.get('/stage-counts', authz.deals.view, DealsBoardController.stageCounts);
router.post('/bulk-delete', authz.deals.delete, DealsBoardController.bulkDelete);

export default router;

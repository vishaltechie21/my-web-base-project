import { Router } from 'express';
import { InventoryDashboardController } from '../controllers/inventoryDashboardController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/', authz.units.view, InventoryDashboardController.getDashboard);
router.get('/projects', authz.units.view, InventoryDashboardController.getProjects);
router.get('/status-units/:statusLabel', authz.units.view, InventoryDashboardController.getStatusUnits);

export default router;

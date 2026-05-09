import { Router } from 'express';
import { InventoryDashboardController } from '../controllers/inventoryDashboardController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/', InventoryDashboardController.getDashboard);
router.get('/projects', InventoryDashboardController.getProjects);
router.get('/status-units/:statusLabel', InventoryDashboardController.getStatusUnits);

export default router;

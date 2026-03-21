import { Router } from 'express';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { ProjectsController } from '../controllers/projectsController.js';

const router = Router();

// Apply auth middleware to all routes
router.use(extractUserFromHeaders);

// Project management
router.get('/', ProjectsController.getLeadsProjects);
router.get('/overdue-units', ProjectsController.getOverdueUnits);
router.get('/:id', ProjectsController.getProject);
router.post('/', ProjectsController.createProject);
router.put('/:id', ProjectsController.updateProject);
router.delete('/:id', ProjectsController.deleteProject);

// Special project actions
router.post('/reorder-grids', ProjectsController.reorderGrids);
router.post('/release-unit', ProjectsController.releaseUnitFromHold);
router.post('/cleanup-holds', ProjectsController.cleanupExpiredHolds);
router.get('/inventory-dashboard', ProjectsController.getInventoryDashboardData);
router.get('/status-units', ProjectsController.getStatusUnits);

export default router;

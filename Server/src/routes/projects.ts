import { Router } from 'express';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import { ProjectsController } from '../controllers/projectsController.js';

const router = Router();

// Apply auth middleware to all routes
router.use(authenticateJWT);

// Project management
router.get('/', ProjectsController.getLeadsProjects);
router.get('/overdue-units', ProjectsController.getOverdueUnits);
router.get('/overdue-price-units', ProjectsController.getOverduePriceUnits);
router.get('/inventory-dashboard', ProjectsController.getInventoryDashboardData);
router.get('/status-units', ProjectsController.getStatusUnits);
router.get('/next-grid-position', ProjectsController.findNextAvailableGridPosition);
router.get('/:id/quotation-hold-map', ProjectsController.getQuotationHoldMap);
router.get('/:id', ProjectsController.getProject);

// Admin/Organization only routes
router.post('/', authorizeRole(['administrator', 'organization']), ProjectsController.createProject);
router.put('/:id', authorizeRole(['administrator', 'organization']), ProjectsController.updateProject);
router.patch('/:id', authorizeRole(['administrator', 'organization']), ProjectsController.updateProject);
router.delete('/:id', authorizeRole(['administrator', 'organization']), ProjectsController.deleteProject);

// Block management
router.get('/:id/blocks', ProjectsController.getBlocks);
router.post('/:id/blocks', authorizeRole(['administrator', 'organization']), ProjectsController.createBlock);
router.put('/blocks/:blockId', authorizeRole(['administrator', 'organization']), ProjectsController.updateBlock);
router.delete('/blocks/:blockId', authorizeRole(['administrator', 'organization']), ProjectsController.deleteBlock);

// Plot management
router.post('/:id/plots', authorizeRole(['administrator', 'organization']), ProjectsController.createPlot);
router.put('/plots/:plotId', authorizeRole(['administrator', 'organization', 'manager', 'agent']), ProjectsController.updatePlot);
router.delete('/plots/:plotId', authorizeRole(['administrator', 'organization']), ProjectsController.deletePlot);
router.delete('/:projectId/plots-all', authorizeRole(['administrator', 'organization']), ProjectsController.deletePlotsByProjectId);
router.post('/reassign-plot', authorizeRole(['administrator', 'organization']), ProjectsController.reassignPlotToBlock);
router.post('/bulk-reassign-plots', authorizeRole(['administrator', 'organization']), ProjectsController.bulkReassignPlotsToBlocks);
router.post('/auto-assign-units', authorizeRole(['administrator', 'organization']), ProjectsController.autoAssignUnitsToBlock);

// Special project actions
router.post('/reorder-grids', authorizeRole(['administrator', 'organization']), ProjectsController.reorderGrids);
router.post('/release-unit', ProjectsController.releaseUnitFromHold);
router.post('/cleanup-holds', authorizeRole(['administrator', 'organization', 'manager']), ProjectsController.cleanupExpiredHolds);

export default router;

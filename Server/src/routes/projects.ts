import { Router } from 'express';
import { authenticateJWT, authorizeRole } from '../middleware/auth.js';
import { ProjectsController } from '../controllers/projectsController.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

router.get('/', authz.dealStageInventory.read, ProjectsController.getLeadsProjects);
router.get('/overdue-units', authz.units.view, ProjectsController.getOverdueUnits);
router.get('/inventory-dashboard', authz.units.view, ProjectsController.getInventoryDashboardData);
router.get('/status-units', authz.units.view, ProjectsController.getStatusUnits);
router.get('/next-grid-position', authz.units.view, ProjectsController.findNextAvailableGridPosition);
router.get('/:id/quotation-hold-map', authz.dealStageInventory.read, ProjectsController.getQuotationHoldMap);
router.get('/:id', authz.dealStageInventory.read, ProjectsController.getProject);

router.post('/', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.createProject);
router.put('/:id', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.editProjects, ProjectsController.updateProject);
router.patch('/:id', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.editProjects, ProjectsController.updateProject);
router.delete('/:id', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.deleteProject);

router.get('/:id/blocks', authz.units.view, ProjectsController.getBlocks);
router.post('/:id/blocks', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.createBlock);
router.put('/blocks/:blockId', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.updateBlock);
router.delete('/blocks/:blockId', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.deleteBlock);

router.post('/:id/plots', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.createPlot);
router.put('/plots/:plotId', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.edit, ProjectsController.updatePlot);
router.delete('/plots/:plotId', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.deletePlot);
router.delete('/:projectId/plots-all', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.deletePlotsByProjectId);
router.post('/reassign-plot', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.reassignPlotToBlock);
router.post('/bulk-reassign-plots', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.bulkReassignPlotsToBlocks);
router.post('/auto-assign-units', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.autoAssignUnitsToBlock);

router.post('/reorder-grids', authorizeRole(['administrator', 'organization', 'manager', 'agent']), authz.units.addProjects, ProjectsController.reorderGrids);
router.post('/release-unit', authz.units.edit, ProjectsController.releaseUnitFromHold);
router.post('/cleanup-holds', authorizeRole(['administrator', 'organization', 'manager']), authz.units.edit, ProjectsController.cleanupExpiredHolds);

export default router;

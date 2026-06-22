import { Response } from 'express';
import { CustomRequest } from '../middleware/auth.js';
import { ProjectsService } from '../services/projectsService.js';
import { QuotationHoldMapService } from '../services/quotationHoldMapService.js';
import { InventoryDashboardBackendService } from '../services/inventoryDashboardBackendService.js';
import { loadAuthContext } from '../authorization/authContextLoader.js';

function getErrorMessage(error: unknown): string {
  if (!error) return 'Unknown error';
  if (error instanceof Error) return error.message;
  if (typeof error === 'object') {
    const errObj = error as Record<string, unknown>;
    if (typeof errObj.message === 'string') return errObj.message;
    if (typeof errObj.error === 'string') return errObj.error;
    if (typeof errObj.error === 'object' && errObj.error !== null) {
      const subErr = errObj.error as Record<string, unknown>;
      if (typeof subErr.message === 'string') return subErr.message;
    }
  }
  return String(error);
}

export class ProjectsController {
  private static parseDashboardDays(value: unknown): number {
    if (value === undefined || value === null || value === '') return 30;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 30;
  }

  /**
   * Get all projects for an organization
   */
  static async getLeadsProjects(req: CustomRequest, res: Response) {
    try {
      const { organizationId, userRole, userId } = req;
      if (!organizationId && userRole !== 'administrator') {
        return res.status(400).json({ error: 'Organization ID not found' });
      }

      const includeHidden = req.query.includeHidden === 'true';
      const projects = await ProjectsService.getLeadsProjects(
        organizationId || '',
        userRole || '',
        userId || '',
        includeHidden,
        req.query.organizationId as string
      );

      return res.status(200).json(projects);
    } catch (error: unknown) {
      console.error('Error in getLeadsProjects controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Quotation hold expiry map for inventory UI (same rules as project access).
   */
  static async getQuotationHoldMap(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { organizationId, userRole, userId } = req;
      if (!id) return res.status(400).json({ error: 'Project ID is required' });
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const project = await ProjectsService.getProject(id, organizationId || null, userRole || '', userId || '');
      const plots = (project as { plots?: { id: string }[] }).plots || [];
      const plotIds = plots.map((p) => p.id);

      const holdMap = await QuotationHoldMapService.getHoldInfoMapForProject(
        id,
        plotIds,
        userId,
        userRole || '',
        organizationId
      );

      return res.status(200).json({ success: true, holdMap });
    } catch (error: unknown) {
      console.error('Error in getQuotationHoldMap controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Get project by ID
   */
  static async getProject(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { organizationId, userRole, userId } = req;

      if (!id) return res.status(400).json({ error: 'Project ID is required' });

      const project = await ProjectsService.getProject(id, organizationId || null, userRole || '', userId || '');
      return res.status(200).json(project);
    } catch (error: unknown) {
      console.error('Error in getProject controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Create a new project
   */
  static async createProject(req: CustomRequest, res: Response) {
    try {
      const { organizationId, userId } = req;
      if (!organizationId) return res.status(400).json({ error: 'Organization ID not found' });

      const projectData = req.body;
      const project = await ProjectsService.createProject(projectData, organizationId, userId || '');

      return res.status(201).json(project);
    } catch (error: unknown) {
      console.error('Error in createProject controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Update project details
   */
  static async updateProject(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { organizationId, userRole } = req;
      const projectData = req.body;

      if (!id) return res.status(400).json({ error: 'Project ID is required' });

      const project = await ProjectsService.updateProject(id, projectData, organizationId || null, userRole || '');
      return res.status(200).json(project);
    } catch (error: unknown) {
      console.error('Error in updateProject controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Delete project
   */
  static async deleteProject(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { organizationId, userRole } = req;

      if (!id) return res.status(400).json({ error: 'Project ID is required' });

      await ProjectsService.deleteProject(id, organizationId || null, userRole || '');
      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      console.error('Error in deleteProject controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Reorder grids for a project/block
   */
  static async reorderGrids(req: CustomRequest, res: Response) {
    try {
      const { projectId, blockId } = req.body;
      if (!projectId) return res.status(400).json({ error: 'Project ID is required' });

      await ProjectsService.reorderGrids(projectId, blockId || null);
      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      console.error('Error in reorderGrids controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Release unit from hold
   */
  static async releaseUnitFromHold(req: CustomRequest, res: Response) {
    try {
      const { plotId, requesterName, leadId } = req.body;
      const { userId, userRole, organizationId } = req;
      if (!plotId) return res.status(400).json({ error: 'Plot ID is required' });
      if (!leadId) return res.status(400).json({ error: 'Lead ID is required to release unit hold' });

      await ProjectsService.releaseUnitFromHold(
        plotId,
        userId || '',
        requesterName,
        leadId,
        userRole,
        organizationId ?? null
      );
      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      console.error('Error in releaseUnitFromHold controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Cleanup expired holds
   */
  static async cleanupExpiredHolds(req: CustomRequest, res: Response) {
    try {
      const results = await ProjectsService.cleanupExpiredHolds();
      return res.status(200).json({ success: true, cleanedCount: results.length });
    } catch (error: unknown) {
      console.error('Error in cleanupExpiredHolds controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Get overdue units
   */
  static async getOverdueUnits(req: CustomRequest, res: Response) {
    try {
      const { organizationId, userRole, userId } = req;
      if (!organizationId && userRole !== 'administrator') {
        return res.status(400).json({ error: 'Organization ID not found' });
      }

      const overdueUnits = await ProjectsService.getOverdueUnits(organizationId || null, userRole || '', userId || '');
      return res.status(200).json(overdueUnits);
    } catch (error: unknown) {
      console.error('Error in getOverdueUnits controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Get overdue price units (admin only)
   */
  static async getOverduePriceUnits(req: CustomRequest, res: Response) {
    try {
      const { organizationId, userRole } = req;
      const overduePriceUnits = await ProjectsService.getOverduePriceUnits(organizationId || null, userRole || '');
      return res.status(200).json(overduePriceUnits);
    } catch (error: unknown) {
      console.error('Error in getOverduePriceUnits controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Get inventory dashboard data
   */
  static async getInventoryDashboardData(req: CustomRequest, res: Response) {
    try {
      const { organizationId, userRole, userId } = req;
      const days = ProjectsController.parseDashboardDays(req.query.days);
      const projectId = req.query.projectId as string;

      if (!organizationId && userRole !== 'administrator') {
        return res.status(400).json({ error: 'Organization ID not found' });
      }

      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const authContext =
        req.authContext ??
        (await loadAuthContext(userId, userRole, organizationId ?? null));

      const service = new InventoryDashboardBackendService({
        id: userId,
        role: userRole || '',
        organization_id: organizationId || null,
        permissions: authContext?.permissions ?? [],
      });

      const data = await service.getInventoryDashboardData(days, projectId);
      return res.status(200).json(data);
    } catch (error: unknown) {
      console.error('Error in getInventoryDashboardData controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Get status units for inventory drill-down
   */
  static async getStatusUnits(req: CustomRequest, res: Response) {
    try {
      const { organizationId, userRole, userId } = req;
      const statusLabel = req.query.statusLabel as string;
      const days = req.query.days === undefined
        ? undefined
        : ProjectsController.parseDashboardDays(req.query.days);
      const projectId = req.query.projectId as string;

      if (!organizationId && userRole !== 'administrator') {
        return res.status(400).json({ error: 'Organization ID not found' });
      }

      if (!statusLabel) {
        return res.status(400).json({ error: 'Status label is required' });
      }

      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const authContext =
        req.authContext ??
        (await loadAuthContext(userId, userRole, organizationId ?? null));

      const service = new InventoryDashboardBackendService({
        id: userId,
        role: userRole || '',
        organization_id: organizationId || null,
        permissions: authContext?.permissions ?? [],
      });

      const units = await service.getStatusUnits(statusLabel, days, projectId);
      return res.status(200).json(units);
    } catch (error: unknown) {
      console.error('Error in getStatusUnits controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Get blocks for a project
   */
  static async getBlocks(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { organizationId, userRole } = req;
      if (!id) return res.status(400).json({ error: 'Project ID is required' });

      const blocks = await ProjectsService.getBlocks(id, organizationId || null, userRole || '');
      return res.status(200).json(blocks);
    } catch (error: unknown) {
      console.error('Error in getBlocks controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Create a block
   */
  static async createBlock(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { organizationId } = req;
      const blockData = req.body;
      if (!id) return res.status(400).json({ error: 'Project ID is required' });
      if (!organizationId) return res.status(400).json({ error: 'Organization ID not found' });

      const block = await ProjectsService.createBlock(id, blockData, organizationId);
      return res.status(201).json(block);
    } catch (error: unknown) {
      console.error('Error in createBlock controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Update a block
   */
  static async updateBlock(req: CustomRequest, res: Response) {
    try {
      const { blockId } = req.params;
      const { organizationId, userRole } = req;
      const blockData = req.body;
      if (!blockId) return res.status(400).json({ error: 'Block ID is required' });

      const block = await ProjectsService.updateBlock(blockId, blockData, organizationId || null, userRole || '');
      return res.status(200).json(block);
    } catch (error: unknown) {
      console.error('Error in updateBlock controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Delete a block
   */
  static async deleteBlock(req: CustomRequest, res: Response) {
    try {
      const { blockId } = req.params;
      const { organizationId, userRole } = req;
      if (!blockId) return res.status(400).json({ error: 'Block ID is required' });

      await ProjectsService.deleteBlock(blockId, organizationId || null, userRole || '');
      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      console.error('Error in deleteBlock controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Create a plot
   */
  static async createPlot(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { organizationId, userRole, userId } = req;
      const plotData = req.body;
      if (!id) return res.status(400).json({ error: 'Project ID is required' });

      const plot = await ProjectsService.createPlot(id, plotData, organizationId || null, userRole || '', userId || undefined);
      return res.status(201).json(plot);
    } catch (error: unknown) {
      console.error('Error in createPlot controller:', error);
      return res.status(500).json({ error: getErrorMessage(error) });
    }
  }

  /**
   * Update a plot
   */
  static async updatePlot(req: CustomRequest, res: Response) {
    try {
      const { plotId } = req.params;
      const { organizationId, userRole, userId } = req;
      const plotData = req.body;
      if (!plotId) return res.status(400).json({ error: 'Plot ID is required' });

      const plot = await ProjectsService.updatePlot(plotId, plotData, organizationId || null, userRole || '', userId || '');
      return res.status(200).json(plot);
    } catch (error: unknown) {
      console.error('Error in updatePlot controller:', error);
      return res.status(500).json({ error: getErrorMessage(error) });
    }
  }

  /**
   * Delete a plot
   */
  static async deletePlot(req: CustomRequest, res: Response) {
    try {
      const { plotId } = req.params;
      const { organizationId, userRole } = req;
      if (!plotId) return res.status(400).json({ error: 'Plot ID is required' });

      await ProjectsService.deletePlot(plotId, organizationId || null, userRole || '');
      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      console.error('Error in deletePlot controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async deletePlotsByProjectId(req: CustomRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const { organizationId, userRole } = req;
      if (!projectId) return res.status(400).json({ error: 'Project ID is required' });

      await ProjectsService.deletePlotsByProjectId(projectId, organizationId || null, userRole || '');
      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      console.error('Error in deletePlotsByProjectId controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async reassignPlotToBlock(req: CustomRequest, res: Response) {
    try {
      const { plotId, blockId, gridRow, gridCol } = req.body;
      const { organizationId, userRole, userId } = req;
      const updated = await ProjectsService.reassignPlotToBlock(plotId, blockId, gridRow, gridCol, organizationId || null, userRole || '', userId || '');
      return res.status(200).json(updated);
    } catch (error: unknown) {
      console.error('Error in reassignPlotToBlock controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async bulkReassignPlotsToBlocks(req: CustomRequest, res: Response) {
    try {
      const { reassignments } = req.body;
      const { organizationId, userRole, userId } = req;
      const results = await ProjectsService.bulkReassignPlotsToBlocks(reassignments, organizationId || null, userRole || '', userId || '');
      return res.status(200).json(results);
    } catch (error: unknown) {
      console.error('Error in bulkReassignPlotsToBlocks controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async autoAssignUnitsToBlock(req: CustomRequest, res: Response) {
    try {
      const { blockId, blockData, projectId } = req.body;
      const { organizationId, userRole, userId } = req;
      const count = await ProjectsService.autoAssignUnitsToBlock(blockId, blockData, projectId, organizationId || null, userRole || '', userId || '');
      return res.status(200).json({ count });
    } catch (error: unknown) {
      console.error('Error in autoAssignUnitsToBlock controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Find next available grid position
   */
  static async findNextAvailableGridPosition(req: CustomRequest, res: Response) {
    try {
      const { projectId, blockId } = req.query;
      if (!projectId) return res.status(400).json({ error: 'Project ID is required' });

      const position = await ProjectsService.findNextAvailableGridPosition(
        projectId as string,
        blockId as string | undefined
      );
      return res.status(200).json(position);
    } catch (error: unknown) {
      console.error('Error in findNextAvailableGridPosition controller:', error);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }
}

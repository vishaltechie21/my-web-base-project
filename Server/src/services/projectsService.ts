import { supabase } from '../config/database.js';
import { HierarchyService } from '../authorization/HierarchyService.js';
import { labelOf, stageWithoutUnits } from './dealStageRules.js';
import { DealStageService } from './dealStageService.js';
import {
  Project,
  ProjectWithPlots,
  Plot,
  Block,
  CreateProjectData,
  UpdateProjectData,
  CreatePlotData,
  UpdatePlotData,
  CreateBlockData,
  UpdateBlockData,
  PlotStatus,
  HoldEntry,
  OverdueUnit,
  PlotHoldCleanupInput,
  InventoryDashboardData,
  UnitDetail
} from '../types/project.js';

export class ProjectsService {
  /**
   * Helper function to fetch all plots for a project with pagination support
   * Handles projects with >1000 plots by using Supabase range queries
   */
  private static async fetchAllPlotsForProject(
    projectId: string,
    selectFields: string = '*',
    additionalFilters?: (query: any) => any
  ): Promise<any[]> {
    let allPlots: any[] = [];

    // Get count first to determine if pagination is needed
    let countQuery = supabase
      .from('plots')
      .select('*', { count: 'exact', head: true })
      .eq('project_id', projectId);

    if (additionalFilters) {
      countQuery = additionalFilters(countQuery);
    }

    const { count: totalPlotsCount } = await countQuery;

    if (totalPlotsCount && totalPlotsCount > 1000) {
      // Use pagination for large projects
      let from = 0;
      const batchSize = 1000;
      let hasMore = true;

      while (hasMore) {
        let query = supabase
          .from('plots')
          .select(selectFields)
          .eq('project_id', projectId)
          .range(from, from + batchSize - 1)
          .order('created_at', { ascending: true }); // Consistent ordering for pagination

        if (additionalFilters) {
          query = additionalFilters(query);
        }

        const { data: plotBatch, error } = await query;

        if (error) throw error;

        if (plotBatch && plotBatch.length > 0) {
          allPlots = allPlots.concat(plotBatch);
          from += batchSize;

          if (plotBatch.length < batchSize) {
            hasMore = false;
          }
        } else {
          hasMore = false;
        }
      }
    } else {
      // Use single query for smaller projects
      let query = supabase
        .from('plots')
        .select(selectFields)
        .eq('project_id', projectId);

      if (additionalFilters) {
        query = additionalFilters(query);
      }

      const { data: plotsData, error } = await query;

      if (error) throw error;
      allPlots = plotsData || [];
    }

    return allPlots;
  }

  /**
   * Calculate grid dimensions for projects without blocks
   */
  private static calculateGridDimensions(numPlots: number): { rows: number; cols: number } {
    if (numPlots <= 0) return { rows: 0, cols: 0 };
    const rows = Math.ceil(Math.sqrt(numPlots));
    const cols = Math.ceil(numPlots / rows);
    return { rows, cols };
  }

  /**
   * Find next available grid position for a plot in a project/block
   */
  static async findNextAvailableGridPosition(
    projectId: string,
    blockId: string | undefined
  ): Promise<{ row: number; col: number }> {
    // Query database for latest plots to avoid race conditions
    let query = supabase
      .from('plots')
      .select('grid_row, grid_col')
      .eq('project_id', projectId);

    if (blockId) {
      query = query.eq('block_id', blockId);
    } else {
      query = query.is('block_id', null);
    }

    const { data: existingPlots, error } = await query;

    if (error) {
      throw new Error(`Failed to fetch existing plots: ${error.message}`);
    }

    // Get grid dimensions
    let maxRows = 0;
    let maxCols = 0;

    if (blockId) {
      const { data: block } = await supabase.from('blocks').select('grid_rows, grid_cols').eq('id', blockId).single();
      if (block) {
        maxRows = block.grid_rows;
        maxCols = block.grid_cols;
      }
    } else {
      const { data: project } = await supabase.from('projects').select('number_of_plots').eq('id', projectId).single();
      if (project) {
        const { rows, cols } = this.calculateGridDimensions(project.number_of_plots);
        maxRows = rows;
        maxCols = cols;
      }
    }

    if (maxRows === 0 || maxCols === 0) {
      maxRows = 1000; // Arbitrary large number as fallback
      maxCols = 10;
    }

    // Create set of occupied positions
    const occupiedPositions = new Set<string>();
    (existingPlots || []).forEach(plot => {
      if (plot.grid_row !== null && plot.grid_col !== null) {
        occupiedPositions.add(`${plot.grid_row}-${plot.grid_col}`);
      }
    });

    // Find first available position
    for (let row = 0; row < maxRows; row++) {
      for (let col = 0; col < maxCols; col++) {
        const positionKey = `${row}-${col}`;
        if (!occupiedPositions.has(positionKey)) {
          return { row, col };
        }
      }
    }

    throw new Error('No available grid positions found');
  }

  /**
   * Project IDs visible to a scoped user (self + reporting descendants).
   * Returns null for administrator/organization (no assignment filter).
   */
  /** Projects this user is personally assigned to (project_agents row). */
  static async getDirectAssignedProjectIds(userId: string): Promise<string[]> {
    const { data: assignments, error } = await supabase
      .from('project_agents')
      .select('project_id')
      .eq('agent_id', userId)
      .eq('is_active', true);

    if (error) throw error;
    return [...new Set((assignments || []).map((row) => String(row.project_id)))];
  }

  /**
   * Team-scoped project IDs (self + visible team) — used for inventory oversight,
   * not for the user's own project picker / projects list.
   */
  static async getAssignedProjectIdsForScopedUser(
    organizationId: string | null | undefined,
    userId: string,
    userRole: string
  ): Promise<string[] | null> {
    if (userRole === 'administrator' || userRole === 'organization') {
      return null;
    }

    const descendants = await HierarchyService.resolveDataScopeUserIds(organizationId, userId);

    const allowedUserIds = [userId, ...descendants];
    const { data: assignments, error: assignmentsError } = await supabase
      .from('project_agents')
      .select('project_id')
      .in('agent_id', allowedUserIds)
      .eq('is_active', true);

    if (assignmentsError) throw assignmentsError;
    return [...new Set((assignments || []).map((row) => String(row.project_id)))];
  }

  /**
   * Helper function to check if a user has access to a project
   */
  static async checkUserHasProjectAccess(userId: string, projectId: string): Promise<boolean> {
    const { data: user, error } = await supabase
      .from('users')
      .select('role, organization_id')
      .eq('id', userId)
      .single();

    if (error || !user) return false;

    if (user.role === 'administrator' || user.role === 'organization') {
      return true;
    }

    const assignedProjectIds = await this.getAssignedProjectIdsForScopedUser(
      user.organization_id,
      userId,
      user.role
    );

    return assignedProjectIds !== null && assignedProjectIds.includes(projectId);
  }

  /**
   * Scoped users may only modify plots in projects assigned to them (or their team).
   */
  private static async assertUserCanModifyPlot(
    projectId: string,
    plotOrganizationId: string,
    organizationId: string | null,
    userRole: string,
    userId: string
  ): Promise<void> {
    if (userRole === 'administrator') {
      return;
    }

    if (userRole === 'organization') {
      if (plotOrganizationId !== userId) {
        throw new Error('Access denied');
      }
      return;
    }

    if (organizationId && plotOrganizationId !== organizationId) {
      throw new Error('Access denied');
    }

    const assignedProjectIds = await this.getAssignedProjectIdsForScopedUser(
      organizationId,
      userId,
      userRole
    );
    if (assignedProjectIds !== null && !assignedProjectIds.includes(projectId)) {
      throw new Error('Project not found or access denied');
    }
  }

  /**
   * Get all projects for an organization
   */
  static async getLeadsProjects(organizationId: string, userRole: string, userId: string, includeHidden = false, projectOrganizationId?: string) {
    let query = supabase.from('projects').select('*');

    if (userRole !== 'administrator') {
      query = query.eq('organization_id', organizationId);
    } else if (projectOrganizationId) {
      query = query.eq('organization_id', projectOrganizationId);
    }

    if (!includeHidden) {
      query = query.or('is_hidden.is.null,is_hidden.eq.false');
    }

    if (userRole !== 'administrator' && userRole !== 'organization') {
      const directProjectIds = await this.getDirectAssignedProjectIds(userId);
      if (directProjectIds.length === 0) return [];
      query = query.in('id', directProjectIds);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data as Project[]) || [];
  }

  /**
   * Get a single project with plots and blocks
   */
  static async getProject(projectId: string, organizationId: string | null, userRole: string, userId?: string) {
    if (userRole !== 'administrator' && userRole !== 'organization') {
      if (!userId) {
        throw new Error('Unauthorized');
      }
      const directProjectIds = await this.getDirectAssignedProjectIds(userId);
      if (!directProjectIds.includes(projectId)) {
        throw new Error('Project not found or access denied');
      }
    }

    let projectQuery = supabase.from('projects').select('*').eq('id', projectId);

    if (userRole !== 'administrator' && organizationId) {
      projectQuery = projectQuery.eq('organization_id', organizationId);
    }

    const { data: projectData, error: projectError } = await projectQuery.single();
    if (projectError) throw projectError;
    if (!projectData) throw new Error('Project not found');

    // Fetch blocks
    const { data: blocks, error: blocksError } = await supabase
      .from('blocks')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: true });

    if (blocksError) console.error('Error fetching blocks:', blocksError);

    // Fetch plots using helper function with pagination support
    const plots = await this.fetchAllPlotsForProject(projectId);

    // Sort plots numerically by plot_number (handle text-to-number conversion)
    const sortedPlots = (plots || []).sort((a, b) => {
      // Extract numeric part from plot_number for proper sorting
      // Trim whitespace and handle edge cases
      const cleanA = String(a.plot_number || '').trim();
      const cleanB = String(b.plot_number || '').trim();
      const numA = parseInt(cleanA) || 0;
      const numB = parseInt(cleanB) || 0;
      return numA - numB;
    });

    const result = {
      ...(projectData as Project),
      blocks: (blocks as Block[]) || [],
      plots: sortedPlots as Plot[],
      assigned_agents: []
    } as ProjectWithPlots;

    // Async cleanup in background to not block the request
    this.cleanupExpiredHolds(projectId).catch(err => console.error('Error in cleanupExpiredHolds:', err));

    return result;
  }

  /**
   * Create a new project
   */
  static async createProject(data: CreateProjectData, organizationId: string, userId: string) {
    if (!data.name || !data.number_of_plots) {
      throw new Error('Name and number of plots are required');
    }

    const { data: project, error } = await supabase
      .from('projects')
      .insert({
        organization_id: organizationId,
        name: data.name,
        description: data.description || null,
        address: data.address,
        number_of_plots: data.number_of_plots,
        is_hidden: data.is_hidden || false,
        logo_url: data.logo_url || null,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;

    // Handle initial blocks if provided
    if (data.blocks && data.blocks.length > 0) {
      for (const blockData of data.blocks) {
        await this.createBlock(project.id, blockData, organizationId);
      }
    }

    return project as Project;
  }

  /**
   * Update project details
   */
  static async updateProject(projectId: string, data: UpdateProjectData, organizationId: string | null, userRole: string) {
    let query = supabase.from('projects').update({
      ...data,
      updated_at: new Date().toISOString()
    }).eq('id', projectId);

    if (userRole !== 'administrator' && organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data: project, error } = await query.select().single();
    if (error) throw error;
    return project as Project;
  }

  /**
   * Delete project
   */
  static async deleteProject(projectId: string, organizationId: string | null, userRole: string) {
    // Check access
    let checkQuery = supabase.from('projects').select('id').eq('id', projectId);
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId);
    }
    const { data: exists } = await checkQuery.single();
    if (!exists) throw new Error('Project not found or unauthorized');

    // Delete plots first (cascade usually handles this but let's be explicit and handle related items)
    const { data: plots } = await supabase.from('plots').select('id').eq('project_id', projectId);
    const plotIds = plots?.map(p => p.id) || [];

    if (plotIds.length > 0) {
      await supabase.from('quotation_items').delete().in('plot_id', plotIds);
      await supabase.from('sale_items').delete().in('plot_id', plotIds);
      await supabase.from('plots').delete().eq('project_id', projectId);
    }

    await supabase.from('blocks').delete().eq('project_id', projectId);
    const { error } = await supabase.from('projects').delete().eq('id', projectId);
    if (error) throw error;

    return { success: true };
  }

  /**
   * Create a block
   */
  static async createBlock(projectId: string, data: CreateBlockData, organizationId: string) {
    const { data: block, error } = await supabase
      .from('blocks')
      .insert({
        project_id: projectId,
        name: data.name,
        number_of_plots: data.number_of_plots,
        grid_rows: data.grid_rows,
        grid_cols: data.grid_cols,
        plot_number_series_start: data.plot_number_series_start || null,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return block as Block;
  }

  /**
   * Reorder grids
   */
  static async reorderGrids(projectId: string, blockId: string | null) {
    // 1. Get project/block info
    const { data: project } = await supabase.from('projects').select('number_of_plots').eq('id', projectId).single();
    if (!project) throw new Error('Project not found');

    let cols = 10;
    if (blockId) {
      const { data: block } = await supabase.from('blocks').select('number_of_plots, grid_cols').eq('id', blockId).single();
      if (block) {
        cols = block.grid_cols;
      }
    } else {
      const dimensions = this.calculateGridDimensions(project.number_of_plots);
      cols = dimensions.cols;
    }

    // 2. Fetch and sort plots with pagination support
    let allPlots: any[] = [];

    // Get count first to determine if pagination is needed
    let countQuery = supabase.from('plots').select('*', { count: 'exact', head: true }).eq('project_id', projectId);
    if (blockId) {
      countQuery = countQuery.eq('block_id', blockId);
    } else {
      countQuery = countQuery.is('block_id', null);
    }

    const { count: totalPlotsCount } = await countQuery;

    if (totalPlotsCount && totalPlotsCount > 1000) {
      // Use pagination for large datasets
      let from = 0;
      const batchSize = 1000;
      let hasMore = true;

      while (hasMore) {
        let query = supabase.from('plots').select('id, grid_row, grid_col, plot_number').eq('project_id', projectId);
        if (blockId) {
          query = query.eq('block_id', blockId);
        } else {
          query = query.is('block_id', null);
        }

        const { data: plotBatch } = await query.range(from, from + batchSize - 1).order('created_at', { ascending: true });

        if (plotBatch && plotBatch.length > 0) {
          allPlots = allPlots.concat(plotBatch);
          from += batchSize;

          if (plotBatch.length < batchSize) {
            hasMore = false;
          }
        } else {
          hasMore = false;
        }
      }
    } else {
      // Use single query for smaller datasets
      let query = supabase.from('plots').select('id, grid_row, grid_col, plot_number').eq('project_id', projectId);
      if (blockId) {
        query = query.eq('block_id', blockId);
      } else {
        query = query.is('block_id', null);
      }

      const { data: plotsData } = await query;
      allPlots = plotsData || [];
    }

    const plots = allPlots;
    if (!plots || plots.length === 0) return;

    plots.sort((a, b) => {
      const cleanA = String(a.plot_number || '').trim();
      const cleanB = String(b.plot_number || '').trim();
      const numA = parseInt(cleanA);
      const numB = parseInt(cleanB);
      const isNumA = !isNaN(numA);
      const isNumB = !isNaN(numB);

      if (isNumA && isNumB) {
        if (numA !== numB) return numA - numB;
        return cleanA.localeCompare(cleanB, undefined, { numeric: true, sensitivity: 'base' });
      }
      if (isNumA) return -1;
      if (isNumB) return 1;
      return cleanA.localeCompare(cleanB, undefined, { numeric: true, sensitivity: 'base' });
    });

    // 3. Update positions
    for (let i = 0; i < plots.length; i++) {
      const plot = plots[i];
      if (!plot) continue;

      const newRow = Math.floor(i / cols);
      const newCol = i % cols;

      if (plot.grid_row !== newRow || plot.grid_col !== newCol) {
        await supabase.from('plots').update({
          grid_row: newRow,
          grid_col: newCol,
          updated_at: new Date().toISOString()
        }).eq('id', plot.id);
      }
    }
  }

  /**
   * Release unit from hold for a specific lead
   * @param plotId - The plot/unit ID to release
   * @param userId - The user ID performing the release
   * @param requesterName - Optional: The name of the requester (for timeline event)
   * @param leadId - REQUIRED: The lead ID to release hold for. Only removes that specific lead's hold entry
   */
  static async releaseUnitFromHold(
    plotId: string,
    userId: string,
    requesterName?: string,
    leadId?: string,
    userRole?: string,
    organizationId?: string | null
  ) {
    const { data: plot } = await supabase
      .from('plots')
      .select('*, projects(id, organization_id)')
      .eq('id', plotId)
      .single();
    if (!plot || (plot.status !== 'hold' && plot.status !== 'strong_hold')) return;

    const project = (Array.isArray(plot.projects) ? (plot.projects as any)[0] : (plot.projects as any)) || {};
    if (userRole) {
      await this.assertUserCanModifyPlot(
        plot.project_id as string,
        project.organization_id as string,
        organizationId ?? null,
        userRole,
        userId
      );
    }

    // ✅ CRITICAL: leadId is REQUIRED to release hold
    if (!leadId) {
      console.warn(`⚠️ releaseUnitFromHold called without leadId for plot ${plotId}. Hold will NOT be released.`);
      return;
    }

    let newStatus: PlotStatus = 'available';
    let newHoldBy: string | null = null;
    let newHoldValidTill: string | null = null;
    let shouldRelease = true;

    if (plot.hold_by) {
      let holdEntries: HoldEntry[] = [];
      try {
        const holdByStr = typeof plot.hold_by === 'string' ? plot.hold_by : JSON.stringify(plot.hold_by);
        if (holdByStr.startsWith('[')) {
          holdEntries = JSON.parse(holdByStr);
        }
      } catch (e) {
        console.error('Error parsing hold_by:', e);
      }

      if (holdEntries.length > 0) {
        // ✅ Filter by lead_id ONLY - removes only the specific lead's hold entry
        const originalLength = holdEntries.length;
        holdEntries = holdEntries.filter(h => h.lead_id !== leadId);

        if (holdEntries.length > 0) {
          // ✅ Other leads still have hold on this unit - keep it on hold
          shouldRelease = false;
          newStatus = plot.status as PlotStatus;
          newHoldBy = JSON.stringify(holdEntries);
          newHoldValidTill = holdEntries.reduce((max, h) => {
            if (!h.till) return max;
            if (!max) return h.till;
            return new Date(h.till) > new Date(max) ? h.till : max;
          }, null as string | null);
        } else {
          // ✅ No more holds - release the unit
        }
      }
    }

    await supabase.from('plots').update({
      status: shouldRelease ? 'available' : newStatus,
      hold_by: shouldRelease ? null : newHoldBy,
      hold_valid_till: shouldRelease ? null : newHoldValidTill,
      updated_at: new Date().toISOString()
    }).eq('id', plotId);

    // Add timeline event
    // Get project organization_id for timeline event
    const { data: plotWithProject } = await supabase
      .from('plots')
      .select('projects(organization_id)')
      .eq('id', plotId)
      .single();

    const plotOrgId = (plotWithProject?.projects as any)?.organization_id;

    await supabase.from('unit_timeline_events').insert({
      plot_id: plotId,
      event_type: 'hold_released',
      title: 'Hold Released',
      description: `Hold released by ${requesterName || 'System'} for lead ${leadId}`,
      created_by: userId,
      organization_id: plotOrgId,
      event_date: new Date().toISOString()
    });
  }

  /**
   * Cleanup expired holds
   */
  static async cleanupExpiredHolds(projectId?: string) {
    const now = new Date().toISOString();

    // Find plots with expired holds
    let query = supabase.from('plots')
      .select('*')
      .in('status', ['hold', 'strong_hold'])
      .lt('hold_valid_till', now);

    if (projectId) {
      query = query.eq('project_id', projectId);
    }

    const { data: expiredPlots } = await query;

    if (!expiredPlots || expiredPlots.length === 0) return [];

    const results = [];
    for (const plot of expiredPlots) {
      // Simple cleanup: set to available
      await supabase.from('plots').update({
        status: 'available',
        hold_by: null,
        hold_valid_till: null,
        updated_at: new Date().toISOString()
      }).eq('id', plot.id);

      // Add timeline event
      // Get project organization_id for timeline event
      const { data: plotWithProject } = await supabase
        .from('plots')
        .select('projects(organization_id)')
        .eq('id', plot.id)
        .single();

      const organizationId = (plotWithProject?.projects as any)?.organization_id;

      await supabase.from('unit_timeline_events').insert({
        plot_id: plot.id,
        event_type: 'hold_expired',
        title: 'Hold Expired',
        description: 'Unit hold has expired automatically.',
        created_by: null, // System generated
        organization_id: organizationId,
        event_date: new Date().toISOString()
      });
      results.push(plot.id);
    }
    return results;
  }

  /**
   * Get overdue units
   */
  static async getOverdueUnits(organizationId: string | null, userRole: string, userId: string) {
    const now = new Date().toISOString();
    let query = supabase.from('plots')
      .select('*, projects(id, name), blocks(id, name)')
      .eq('status', 'strong_hold')
      .lt('hold_valid_till', now);

    if (userRole === 'agent') {
      const { data: user } = await supabase.from('users').select('name').eq('id', userId).single();
      const userName = user?.name || '';
      query = query.or(`hold_by.ilike.%${userId}%,hold_by.ilike.%${userName}%`);
    } else if (userRole !== 'administrator' && organizationId) {
      query = query.eq('projects.organization_id', organizationId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data as any as OverdueUnit[];
  }

  /**
   * Get overdue price units — booked units where overdue_price_date has passed
   */
  static async getOverduePriceUnits(organizationId: string | null, userRole: string) {
    const now = new Date().toISOString();
    let query = supabase.from('plots')
      .select('id, plot_number, status, price, overdue_price_date, overdue_price, projects(id, name), blocks(id, name)')
      .eq('status', 'sold')
      .not('overdue_price_date', 'is', null)
      .lt('overdue_price_date', now);

    if (userRole !== 'administrator' && organizationId) {
      // Filter by projects belonging to the organization
      const { data: orgProjects } = await supabase.from('projects').select('id').eq('organization_id', organizationId);
      const orgProjectIds = (orgProjects || []).map(p => p.id);
      if (orgProjectIds.length === 0) return [];
      query = query.in('project_id', orgProjectIds);
    }

    const { data, error } = await query;
    if (error) throw error;

    return (data || []).map((plot: Record<string, unknown>) => ({
      id: plot.id as string,
      plot_number: plot.plot_number as string,
      status: plot.status as string,
      price: plot.price as number | null,
      overdue_price_date: plot.overdue_price_date as string | null,
      overdue_price: plot.overdue_price as number | null,
      project_name: ((plot.projects as Record<string, unknown> | null)?.name as string) || '',
      block_name: ((plot.blocks as Record<string, unknown> | null)?.name as string) || null
    }));
  }

  /**
   * Get inventory dashboard data
   */
  static async getInventoryDashboardData(organizationId: string | null, userRole: string, days: number = 30, projectId?: string): Promise<InventoryDashboardData> {
    // Total plot count query
    let projectsQuery = supabase.from('projects').select('id');
    if (userRole !== 'administrator' && organizationId) {
      projectsQuery = projectsQuery.eq('organization_id', organizationId);
    }
    const { data: allProjectData } = await projectsQuery;
    const allProjectIds = (allProjectData as Project[])?.map(p => p.id) || [];

    if (allProjectIds.length === 0) return {
      metrics: {
        totalUnits: { label: 'Total Units', value: 0, trend: 0, trendDirection: 'neutral' },
        availableUnits: { label: 'Available', value: 0, trend: 0, trendDirection: 'neutral' },
        holdUnits: { label: 'Hold', value: 0, trend: 0, trendDirection: 'neutral' },
        strongHoldUnits: { label: 'Strong Hold', value: 0, trend: 0, trendDirection: 'neutral' },
        soldUnits: { label: 'Registry', value: 0, trend: 0, trendDirection: 'neutral' },
        bookedUnits: { label: 'Booked', value: 0, trend: 0, trendDirection: 'neutral' }
      },
      actionTrends: [],
      statusDistribution: [],
      recentActions: []
    } as InventoryDashboardData;

    const targetProjectIds = projectId ? [projectId] : allProjectIds;

    // Get all plot statuses with pagination support for large projects
    let allPlotStatuses: any[] = [];

    if (targetProjectIds.length === 1 && targetProjectIds[0]) {
      // Single project - use the pagination helper
      allPlotStatuses = await this.fetchAllPlotsForProject(
        targetProjectIds[0],
        'status',
        undefined
      );
    } else if (targetProjectIds.length > 1) {
      // Multiple projects - fetch each project separately to handle pagination
      for (const currentProjectId of targetProjectIds) {
        if (currentProjectId) {
          const projectPlots = await this.fetchAllPlotsForProject(
            currentProjectId,
            'status',
            undefined
          );
          allPlotStatuses = allPlotStatuses.concat(projectPlots);
        }
      }
    }

    const counts = {
      total: allPlotStatuses.length || 0,
      available: allPlotStatuses.filter(p => p.status === 'available').length || 0,
      hold: allPlotStatuses.filter(p => p.status === 'hold').length || 0,
      strong_hold: allPlotStatuses.filter(p => p.status === 'strong_hold').length || 0,
      booked: allPlotStatuses.filter(p => p.status === 'sold').length || 0,
      sold: allPlotStatuses.filter(p => p.status === 'registry').length || 0
    };

    return {
      metrics: {
        totalUnits: { label: 'Total Units', value: counts.total, trend: 0, trendDirection: 'neutral' },
        availableUnits: { label: 'Available', value: counts.available, trend: 0, trendDirection: 'neutral' },
        holdUnits: { label: 'Hold', value: counts.hold, trend: 0, trendDirection: 'neutral' },
        strongHoldUnits: { label: 'Strong Hold', value: counts.strong_hold, trend: 0, trendDirection: 'neutral' },
        soldUnits: { label: 'Registry', value: counts.sold, trend: 0, trendDirection: 'neutral' },
        bookedUnits: { label: 'Booked', value: counts.booked, trend: 0, trendDirection: 'neutral' }
      },
      actionTrends: [],
      statusDistribution: [
        { name: 'Available', value: counts.available, color: '#10B981' },
        { name: 'Booked', value: counts.booked, color: '#EF4444' },
        { name: 'Hold', value: counts.hold, color: '#F59E0B' },
        { name: 'Strong Hold', value: counts.strong_hold, color: '#8B5CF6' },
        { name: 'Registry', value: counts.sold, color: '#3B82F6' }
      ],
      recentActions: []
    } as InventoryDashboardData;
  }

  /**
   * Get status units for inventory drill-down
   */
  static async getStatusUnits(organizationId: string | null, userRole: string, statusLabel: string, days?: number, projectId?: string): Promise<UnitDetail[]> {
    const statusMap: Record<string, string> = {
      'availableUnits': 'available',
      'holdUnits': 'hold',
      'strongHoldUnits': 'strong_hold',
      'bookedUnits': 'sold',
      'soldUnits': 'registry'
    };

    const targetStatus = statusMap[statusLabel];

    // Get all projects for the organization first
    let projectsQuery = supabase.from('projects').select('id');
    if (userRole !== 'administrator' && organizationId) {
      projectsQuery = projectsQuery.eq('organization_id', organizationId);
    }
    const { data: allProjectData } = await projectsQuery;
    const allProjectIds = (allProjectData as Project[])?.map(p => p.id) || [];

    if (allProjectIds.length === 0) return [];

    const targetProjectIds = projectId ? [projectId] : allProjectIds;
    let allUnits: any[] = [];

    // Fetch units from each project with pagination support
    for (const currentProjectId of targetProjectIds) {
      const projectUnits = await this.fetchAllPlotsForProject(
        currentProjectId,
        `
          id,
          plot_number,
          project_id,
          status,
          updated_at,
          projects!inner (id, name, organization_id),
          blocks (name)
        `,
        (query) => {
          if (targetStatus) {
            query = query.eq('status', targetStatus);
          }
          if (userRole !== 'administrator' && organizationId) {
            query = query.eq('projects.organization_id', organizationId);
          }
          return query;
        }
      );
      allUnits = allUnits.concat(projectUnits);
    }

    // Sort plots numerically by plot_number
    const sortedData = allUnits.sort((a, b) => {
      const numA = parseInt(a.plot_number) || 0;
      const numB = parseInt(b.plot_number) || 0;
      return numA - numB;
    });

    return sortedData.map(plot => ({
      id: plot.id,
      plot_number: plot.plot_number,
      status: plot.status,
      project_id: (Array.isArray(plot.projects) ? (plot.projects as any)[0]?.id : (plot.projects as any)?.id) || '',
      project_name: (Array.isArray(plot.projects) ? (plot.projects as any)[0]?.name : (plot.projects as any)?.name) || '',
      block_name: (Array.isArray(plot.blocks) ? (plot.blocks as any)[0]?.name : (plot.blocks as any)?.name) || null,
      last_action_date: plot.updated_at
    }));
  }

  /**
   * Get all blocks for a project
   */
  static async getBlocks(projectId: string, organizationId: string | null, userRole: string) {
    let checkQuery = supabase.from('projects').select('id').eq('id', projectId)
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId)
    }
    const { data: project } = await checkQuery.single()
    if (!project) throw new Error('Project not found or unauthorized')

    const { data: blocks, error } = await supabase
      .from('blocks')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: true })

    if (error) throw error
    return (blocks as Block[]) || []
  }

  /**
   * Update block details
   */
  static async updateBlock(blockId: string, data: UpdateBlockData, organizationId: string | null, userRole: string) {
    const { data: block } = await supabase.from('blocks').select('project_id').eq('id', blockId).single()
    if (!block) throw new Error('Block not found')

    let checkQuery = supabase.from('projects').select('id').eq('id', block.project_id)
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId)
    }
    const { data: project } = await checkQuery.single()
    if (!project) throw new Error('Access denied')

    const { data: updatedBlock, error } = await supabase
      .from('blocks')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', blockId)
      .select()
      .single()

    if (error) throw error
    return updatedBlock as Block
  }

  /**
   * Delete a block
   */
  static async deleteBlock(blockId: string, organizationId: string | null, userRole: string) {
    const { data: block } = await supabase.from('blocks').select('project_id').eq('id', blockId).single()
    if (!block) throw new Error('Block not found')

    let checkQuery = supabase.from('projects').select('id').eq('id', block.project_id)
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId)
    }
    const { data: project } = await checkQuery.single()
    if (!project) throw new Error('Access denied')

    // Check if block has plots
    const { count } = await supabase
      .from('plots')
      .select('*', { count: 'exact', head: true })
      .eq('block_id', blockId)

    if (count && count > 0) {
      throw new Error('Cannot delete block. It likely contains units. Remove all units from the block first.')
    }

    const { error } = await supabase.from('blocks').delete().eq('id', blockId)
    if (error) throw error
    return { success: true }
  }

  /**
   * Create a new plot
   */
  static async createPlot(projectId: string, data: CreatePlotData, organizationId: string | null, userRole: string, userId?: string) {
    let checkQuery = supabase.from('projects').select('id, organization_id').eq('id', projectId)
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId)
    }
    const { data: project } = await checkQuery.single()
    if (!project) throw new Error('Project not found or unauthorized')

    // Destructure out fields that don't belong in the plots table
    const { organization_id: _orgId, ...plotInsertData } = data;

    const { data: plot, error } = await supabase
      .from('plots')
      .insert({
        ...plotInsertData,
        project_id: projectId,
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) throw error

    // Reorder grids of this project/block so that they are sorted in ascending order of plot_number
    try {
      await this.reorderGrids(projectId, plot.block_id || null);
    } catch (reorderError) {
      console.error('Failed to automatically reorder grids on creation:', reorderError);
    }

    // Fetch the updated plot data (which now has the correct reordered grid_row and grid_col)
    const { data: updatedPlot } = await supabase
      .from('plots')
      .select('*')
      .eq('id', plot.id)
      .single();

    const finalPlot = updatedPlot || plot;

    // Create unit_created timeline event
    await supabase.from('unit_timeline_events').insert({
      plot_id: finalPlot.id,
      event_type: 'unit_created',
      title: 'Unit Created',
      description: `Unit ${finalPlot.plot_number} was created`,
      created_by: userId || null,
      organization_id: project.organization_id,
      event_date: new Date().toISOString()
    });

    return finalPlot as Plot
  }

  /**
   * Update plot details
   */
  static async updatePlot(plotId: string, data: UpdatePlotData, organizationId: string | null, userRole: string, userId: string) {
    // 1. Fetch current plot and project info
    const { data: plot, error: plotError } = await supabase.from('plots').select('*, projects(id, organization_id)').eq('id', plotId).single();
    if (plotError || !plot) throw new Error('Plot not found');

    const project = (Array.isArray(plot.projects) ? (plot.projects as any)[0] : (plot.projects as any)) || {};
    const isAdministrator = userRole === 'administrator';

    if (!isAdministrator && organizationId && project.organization_id !== organizationId) {
      throw new Error('Access denied');
    }

    await this.assertUserCanModifyPlot(
      plot.project_id as string,
      project.organization_id as string,
      organizationId,
      userRole,
      userId
    );

    const previousStatus = plot.status;
    const previousHoldBy = plot.hold_by;
    const previousPrice = plot.price;

    // CONFLICT VALIDATION: Prevent conflicting strong hold changes
    if (data.status === 'strong_hold' && previousStatus === 'strong_hold') {
      throw new Error('This unit has already been placed on Strong Hold by another user. Action aborted.');
    }

    // Prepare update payload
    const updatePayload: any = {
      ...data,
      updated_at: new Date().toISOString()
    };

    // Remove properties that don't belong in the DB schema
    delete updatePayload.exclude_lead_id;

    // Plot number uniqueness check
    if (data.plot_number) {
      let query = supabase.from('plots').select('id').eq('project_id', plot.project_id).ilike('plot_number', data.plot_number).neq('id', plotId);
      if (plot.block_id) query = query.eq('block_id', plot.block_id);
      else query = query.is('block_id', null);

      const { data: exists } = await query.maybeSingle();
      if (exists) throw new Error(`Plot number "${data.plot_number}" already exists in this block`);
    }

    // Hold clearing logic
    if (['sold', 'registry', 'available', 'resell'].includes(updatePayload.status as string)) {
      updatePayload.hold_by = null;
      updatePayload.hold_valid_till = null;
    }

    // Date defaults
    if (updatePayload.status && updatePayload.status !== 'registry' && updatePayload.registry_date === undefined) updatePayload.registry_date = null;
    if (updatePayload.status && updatePayload.status !== 'sold' && updatePayload.expected_registry_date === undefined) updatePayload.expected_registry_date = null;
    if (updatePayload.status && (updatePayload.status === 'available' || updatePayload.status === 'resell') && updatePayload.sold_date === undefined) {
      updatePayload.sold_date = null;
      updatePayload.registry_name = null;
    }
    if (updatePayload.status && (updatePayload.status === 'sold' || updatePayload.status === 'registry') && previousStatus !== 'sold' && previousStatus !== 'registry' && updatePayload.sold_date === undefined) {
      updatePayload.sold_date = new Date().toISOString().split('T')[0];
    }

    // Strong hold winner filtering
    if (updatePayload.status === 'strong_hold') {
      try {
        const currentHoldBy = updatePayload.hold_by || plot.hold_by;
        const holdByStr = typeof currentHoldBy === 'string' ? currentHoldBy : JSON.stringify(currentHoldBy);
        if (holdByStr?.trim().startsWith('[')) {
          const holdEntries = JSON.parse(holdByStr) as HoldEntry[];
          const verifiedEntry = holdEntries.find(h => h.otp_verified === true);
          if (verifiedEntry) {
            updatePayload.hold_by = JSON.stringify([verifiedEntry]);
            if (verifiedEntry.till) updatePayload.hold_valid_till = verifiedEntry.till;
          }
        }
      } catch (e) {
        console.error('Error filtering hold_by for strong hold:', e);
      }
    }

    // Perform the update
    const { data: rawPlotData, error: updateError } = await supabase.from('plots').update(updatePayload).eq('id', plotId).select().single();
    if (updateError || !rawPlotData) throw new Error('Failed to update plot: ' + updateError?.message);

    // Reorder grids if plot_number or block_id changed
    const plotNumberChanged = data.plot_number !== undefined && data.plot_number !== plot.plot_number;
    const blockIdChanged = data.block_id !== undefined && data.block_id !== plot.block_id;

    if (plotNumberChanged || blockIdChanged) {
      try {
        await this.reorderGrids(plot.project_id, rawPlotData.block_id || null);
        if (blockIdChanged) {
          await this.reorderGrids(plot.project_id, plot.block_id || null);
        }
      } catch (reorderError) {
        console.error('Failed to automatically reorder grids on update:', reorderError);
      }
    }

    // Fetch the final plot data with updated grid positions
    const { data: finalPlot } = await supabase.from('plots').select('*').eq('id', plotId).single();
    const plotData = finalPlot || rawPlotData;

    // Cascading lead updates if unit became exclusive
    const isSoldOrRegistryStatus = (data.status === 'sold' || data.status === 'registry') && previousStatus !== 'sold' && previousStatus !== 'registry';
    const isStrongHoldStatus = data.status === 'strong_hold' && previousStatus !== 'strong_hold';

    if ((isSoldOrRegistryStatus || isStrongHoldStatus) && previousHoldBy) {
      let holdEntries: HoldEntry[] = [];
      try {
        const holdByStr = typeof previousHoldBy === 'string' ? previousHoldBy : JSON.stringify(previousHoldBy);
        if (holdByStr.startsWith('[')) holdEntries = JSON.parse(holdByStr);
      } catch (e) { console.error('Error parsing previous_hold_by:', e); }

      let winningLeadId: string | null = null;
      if (isStrongHoldStatus && plotData.hold_by) {
        try {
          const newHoldByStr = typeof plotData.hold_by === 'string' ? plotData.hold_by : JSON.stringify(plotData.hold_by);
          if (newHoldByStr.startsWith('[')) {
            const verified = (JSON.parse(newHoldByStr) as HoldEntry[]).find(h => h.otp_verified === true);
            if (verified) winningLeadId = verified.lead_id || null;
          }
        } catch (e) { console.error('Error identifying winner:', e); }
      }

      const losers = holdEntries.filter(h => h.lead_id && h.lead_id !== winningLeadId);
      const loserLeadIds = losers.map(l => l.lead_id).filter(Boolean) as string[];

      if (loserLeadIds.length > 0) {
        const stages = await DealStageService.getStages(project.organization_id);
        const nextStage = stageWithoutUnits(stages);
        const nextLabel = labelOf(nextStage, stages);
        const { error: stageError } = await supabase.from('leads').update({
          deal_stage: nextStage,
          plot_id: null,
          primary_plot_id: null,
          plot_ids: [],
          updated_at: new Date().toISOString()
        }).in('id', loserLeadIds).neq('deal_stage', 'Closed Won').neq('deal_stage', 'Closed Lost');
        if (stageError) console.error('Deals that lost their unit could not be moved back:', stageError);

        // Create timeline events and notifications for losers
        for (const loser of losers) {
          if (!loser.lead_id) continue;
          const lossReason = isStrongHoldStatus ? 'another customer put unit on Strong Hold' : `unit was sold to another customer`;

          await supabase.from('timeline_events').insert({
            lead_id: loser.lead_id,
            event_type: 'status_change',
            event_subtype: 'status_updated',
            title: isStrongHoldStatus ? 'Unit Put on Strong Hold by Another' : 'Unit Sold to Someone Else',
            description: `Deal stage changed to ${nextLabel} because unit ${plotData.plot_number} ${lossReason}.`,
            metadata: { plot_id: plotId, plot_number: plotData.plot_number, audit_log: true },
            priority: 'high',
            created_at: new Date().toISOString()
          });

          if (loser.agent_id) {
            const hasAccess = await ProjectsService.checkUserHasProjectAccess(loser.agent_id, plotData.project_id);
            if (hasAccess) {
              await supabase.from('notification').insert({
                user_id: loser.agent_id,
                title: `Unit ${plotData.plot_number} ${isStrongHoldStatus ? 'on Strong Hold' : 'Sold'}`,
                body: `You have lost the hold on unit ${plotData.plot_number} for your lead. Deal stage updated to ${nextLabel}.`,
                type: 'unit_status_changed',
                priority: 'high',
                lead_id: loser.lead_id,
                organization_id: project.organization_id,
                created_at: new Date().toISOString(),
                metadata: { project_id: plotData.project_id }
              });
            }
          }
        }
      }

      // Notification for the winner
      if (isStrongHoldStatus && winningLeadId) {
        const { data: winnerLead } = await supabase.from('leads').select('assigned_to').eq('id', winningLeadId).single();
        if (winnerLead?.assigned_to) {
          const hasAccess = await ProjectsService.checkUserHasProjectAccess(winnerLead.assigned_to, plotData.project_id);
          if (hasAccess) {
            await supabase.from('notification').insert({
              user_id: winnerLead.assigned_to,
              title: `Strong Hold Successful: Unit ${plotData.plot_number}`,
              body: `Unit ${plotData.plot_number} successfully placed on Strong Hold for your lead.`,
              type: 'unit_status_changed',
              priority: 'normal',
              lead_id: winningLeadId,
              organization_id: project.organization_id,
              created_at: new Date().toISOString(),
              metadata: { project_id: plotData.project_id }
            });
          }
        }
      }
    }

    const formatStatusName = (status: string | undefined): string => {
      if (!status) return '';
      const map: Record<string, string> = {
        available: 'available',
        sold: 'booked',
        hold: 'hold',
        strong_hold: 'strong hold',
        registry: 'sold',
        resell: 'resell'
      };
      return map[status] || status;
    };

    // Create timeline events for status changes
    const isStatusChanged = data.status && data.status !== previousStatus;
    const isPriceChanged = data.price !== undefined && data.price !== previousPrice;

    if (isStatusChanged) {
      // Status change timeline event
      await supabase.from('unit_timeline_events').insert({
        plot_id: plotId,
        event_type: 'status_change',
        title: 'Status Changed',
        description: `Unit status changed from ${formatStatusName(previousStatus)} to ${formatStatusName(data.status)}`,
        metadata: {
          previous_status: previousStatus,
          new_status: data.status,
          previous_hold_by: previousHoldBy,
          hold_by: data.hold_by,
          previous_price: previousPrice,
          new_price: data.price,
          sold_to: data.sold_to,
          sold_by: data.sold_by,
          sold_date: data.sold_date,
          registry_date: data.registry_date,
          expected_registry_date: data.expected_registry_date,
          registry_name: data.registry_name
        },
        created_by: userId,
        organization_id: project.organization_id,
        event_date: new Date().toISOString()
      });

      // Specific event types for certain status changes
      if (data.status === 'sold' && previousStatus !== 'sold') {
        await supabase.from('unit_timeline_events').insert({
          plot_id: plotId,
          event_type: 'sold',
          title: 'Unit Booked',
          description: `Unit ${plotData.plot_number} has been booked${data.sold_to ? ` to ${data.sold_to}` : ''}`,
          metadata: {
            sold_to: data.sold_to,
            sold_by: data.sold_by,
            sold_date: data.sold_date,
            expected_registry_date: data.expected_registry_date
          },
          created_by: userId,
          organization_id: project.organization_id,
          event_date: new Date().toISOString()
        });
      }

      if ((data.status === 'hold' || data.status === 'strong_hold') && (previousStatus !== 'hold' && previousStatus !== 'strong_hold')) {
        await supabase.from('unit_timeline_events').insert({
          plot_id: plotId,
          event_type: 'hold_assigned',
          title: `Unit Put on ${data.status === 'strong_hold' ? 'Strong ' : ''}Hold`,
          description: `Unit ${plotData.plot_number} has been put on ${data.status === 'strong_hold' ? 'strong ' : ''}hold`,
          metadata: {
            hold_by: data.hold_by,
            hold_valid_till: data.hold_valid_till,
            previous_status: previousStatus
          },
          created_by: userId,
          organization_id: project.organization_id,
          event_date: new Date().toISOString()
        });
      }
    }

    // Price change timeline event
    if (data.price !== undefined && data.price !== previousPrice) {
      await supabase.from('unit_timeline_events').insert({
        plot_id: plotId,
        event_type: 'price_updated',
        title: 'Price Updated',
        description: `Unit price changed from ₹${previousPrice?.toLocaleString('en-IN') || 'N/A'} to ₹${data.price?.toLocaleString('en-IN') || 'N/A'}`,
        metadata: {
          previous_price: previousPrice,
          new_price: data.price,
          price_change: data.price && previousPrice ? data.price - previousPrice : null
        },
        created_by: userId,
        organization_id: project.organization_id,
        event_date: new Date().toISOString()
      });
    }

    // Unit timeline event for general details update (if no status/price change occurred)
    if (!isStatusChanged && !isPriceChanged) {
      // Check if there are other changes (excluding status, price, and technical fields)
      const { status: _s, price: _p, updated_at: _u, ...otherFields } = data as any;
      
      // Filter to only include fields that actually changed
      const actualChanges: Record<string, any> = {};
      Object.entries(otherFields).forEach(([key, value]) => {
        const oldValue = (plot as any)[key];
        
        // Skip technical fields and null/empty string mismatches
        if (oldValue === value || (oldValue === null && value === '') || (oldValue === '' && value === null)) {
          return;
        }

        // Special handling for date strings (ignore time part if it's a date-only field)
        if (typeof value === 'string' && typeof oldValue === 'string') {
          const vDate = value.split('T')[0];
          const oDate = oldValue.split('T')[0];
          if (vDate && oDate && vDate === oDate && /^\d{4}-\d{2}-\d{2}$/.test(vDate)) {
            return;
          }
        }

        actualChanges[`previous_${key}`] = oldValue === '' || oldValue === null || oldValue === undefined ? 'None' : oldValue;
        actualChanges[key] = value === '' || value === null || value === undefined ? 'None' : value;
      });

      if (Object.keys(actualChanges).length > 0) {
        await supabase.from('unit_timeline_events').insert({
          plot_id: plotId,
          event_type: 'details_updated',
          title: 'Unit Updated',
          description: `Plot ${plotData.plot_number} details updated`,
          metadata: { ...actualChanges },
          created_by: userId,
          organization_id: project.organization_id,
          event_date: new Date().toISOString()
        });
      }
    }

    return plotData as Plot;
  }

  /**
   * Delete a plot
   */
  static async deletePlot(plotId: string, organizationId: string | null, userRole: string) {
    const { data: plot } = await supabase.from('plots').select('project_id, block_id').eq('id', plotId).single()
    if (!plot) throw new Error('Plot not found')

    let checkQuery = supabase.from('projects').select('id').eq('id', plot.project_id)
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId)
    }
    const { data: project } = await checkQuery.single()
    if (!project) throw new Error('Access denied')

    const { error } = await supabase.from('plots').delete().eq('id', plotId)
    if (error) throw error

    // Reorder grids of this project/block so that they are compacted and sorted in ascending order of plot_number
    try {
      await this.reorderGrids(plot.project_id, plot.block_id || null);
    } catch (reorderError) {
      console.error('Failed to automatically reorder grids on deletion:', reorderError);
    }

    return { success: true }
  }

  /**
   * Delete all plots for a project (with safety checks)
   */
  static async deletePlotsByProjectId(projectId: string, organizationId: string | null, userRole: string) {
    // 1. Verify access
    let checkQuery = supabase.from('projects').select('id, organization_id').eq('id', projectId);
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId);
    }
    const { data: project } = await checkQuery.single();
    if (!project) throw new Error('Project not found or unauthorized');

    // 2. Check for sold/hold plots
    const { data: protectedPlots } = await supabase.from('plots').select('id, status').eq('project_id', projectId).in('status', ['sold', 'hold', 'strong_hold']);
    if (protectedPlots && protectedPlots.length > 0) {
      throw new Error(`Cannot delete: ${protectedPlots.length} units are sold or on hold.`);
    }

    // 3. Delete
    const { error } = await supabase.from('plots').delete().eq('project_id', projectId);
    if (error) throw error;
    return { success: true };
  }

  /**
   * Reassign plot to block
   */
  static async reassignPlotToBlock(
    plotId: string,
    blockId: string | null,
    gridRow: number,
    gridCol: number,
    organizationId: string | null,
    userRole: string,
    userId: string,
    skipReorder = false
  ) {
    const { data: plot } = await supabase.from('plots').select('project_id, block_id').eq('id', plotId).single();
    if (!plot) throw new Error('Plot not found');

    let checkQuery = supabase.from('projects').select('id').eq('id', plot.project_id);
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId);
    }
    const { data: project } = await checkQuery.single();
    if (!project) throw new Error('Access denied');

    // Validation (simple for now)
    const { data: updatedPlot, error } = await supabase
      .from('plots')
      .update({
        block_id: blockId,
        grid_row: gridRow,
        grid_col: gridCol,
        updated_at: new Date().toISOString()
      })
      .eq('id', plotId)
      .select()
      .single();

    if (error) throw error;

    if (!skipReorder) {
      try {
        await this.reorderGrids(plot.project_id, blockId);
        if (plot.block_id !== blockId) {
          await this.reorderGrids(plot.project_id, plot.block_id);
        }
      } catch (reorderError) {
        console.error('Failed to automatically reorder grids on reassignment:', reorderError);
      }
    }

    const { data: finalPlot } = await supabase.from('plots').select('*').eq('id', plotId).single();
    return (finalPlot || updatedPlot) as Plot;
  }

  /**
   * Bulk reassign plots
   */
  static async bulkReassignPlotsToBlocks(
    reassignments: Array<{ plotId: string, blockId: string | null, newGridRow: number, newGridCol: number }>,
    organizationId: string | null,
    userRole: string,
    userId: string
  ) {
    const results = [];
    const affectedBlocks = new Set<string | null>();
    let projectId: string | null = null;

    for (const r of reassignments) {
      const { data: plot } = await supabase.from('plots').select('project_id, block_id').eq('id', r.plotId).single();
      if (plot) {
        projectId = plot.project_id;
        affectedBlocks.add(plot.block_id || null);
      }
      affectedBlocks.add(r.blockId || null);

      const updated = await this.reassignPlotToBlock(
        r.plotId,
        r.blockId,
        r.newGridRow,
        r.newGridCol,
        organizationId,
        userRole,
        userId,
        true // skipReorder
      );
      results.push(updated);
    }

    // Run reorderGrids exactly once for each unique block ID that was affected
    if (projectId) {
      for (const blockId of affectedBlocks) {
        try {
          await this.reorderGrids(projectId, blockId);
        } catch (reorderError) {
          console.error(`Failed to automatically reorder grids for block ${blockId} after bulk reassignment:`, reorderError);
        }
      }
    }

    return results;
  }

  /**
   * Auto assign units to block
   */
  static async autoAssignUnitsToBlock(blockId: string, blockData: { number_of_plots: number, grid_cols: number }, projectId: string, organizationId: string | null, userRole: string, userId: string) {
    // Get unassigned plots
    const { data: unassignedPlots } = await supabase
      .from('plots')
      .select('id, plot_number')
      .eq('project_id', projectId)
      .is('block_id', null)
      .limit(blockData.number_of_plots);

    if (!unassignedPlots || unassignedPlots.length === 0) return 0;

    // Sort plots numerically by plot_number
    const sortedPlots = unassignedPlots.sort((a, b) => {
      const numA = parseInt(a.plot_number) || 0;
      const numB = parseInt(b.plot_number) || 0;
      return numA - numB;
    });

    const reassignments = sortedPlots.map((plot, index) => ({
      plotId: plot.id,
      blockId,
      newGridRow: Math.floor(index / blockData.grid_cols),
      newGridCol: index % blockData.grid_cols
    }));

    await this.bulkReassignPlotsToBlocks(reassignments, organizationId, userRole, userId);
    return reassignments.length;
  }

}

import { supabase } from '../config/database.js';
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
   * Calculate grid dimensions for projects without blocks
   */
  private static calculateGridDimensions(numPlots: number): { rows: number; cols: number } {
    if (numPlots <= 0) return { rows: 0, cols: 0 };
    const rows = Math.ceil(Math.sqrt(numPlots));
    const cols = Math.ceil(numPlots / rows);
    return { rows, cols };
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

    // Agent-specific logic
    if (userRole === 'agent') {
      const { data: assignments, error: assignmentsError } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', userId)
        .eq('is_active', true);

      if (assignmentsError) throw assignmentsError;
      const projectIds = (assignments || []).map(a => a.project_id);
      if (projectIds.length === 0) return [];
      query = query.in('id', projectIds);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data as Project[]) || [];
  }

  /**
   * Get a single project with plots and blocks
   */
  static async getProject(projectId: string, organizationId: string | null, userRole: string) {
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

    // Fetch plots (paginated if needed, but for service we might want all or use range)
    // For now get all
    const { data: plots, error: plotsError } = await supabase
      .from('plots')
      .select('*')
      .eq('project_id', projectId)
      .order('plot_number', { ascending: true });

    if (plotsError) throw plotsError;

    const result = {
      ...(projectData as Project),
      blocks: (blocks as Block[]) || [],
      plots: (plots as Plot[]) || [],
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

    // 2. Fetch and sort plots
    let query = supabase.from('plots').select('id, grid_row, grid_col').eq('project_id', projectId);
    if (blockId) {
      query = query.eq('block_id', blockId);
    } else {
      query = query.is('block_id', null);
    }

    const { data: plots } = await query;
    if (!plots || plots.length === 0) return;

    plots.sort((a, b) => {
      if (a.grid_row === b.grid_row) return a.grid_col - b.grid_col;
      return a.grid_row - b.grid_row;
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
   * Release unit from hold
   */
  static async releaseUnitFromHold(plotId: string, userId: string, requesterName?: string) {
    const { data: plot } = await supabase.from('plots').select('*').eq('id', plotId).single();
    if (!plot || (plot.status !== 'hold' && plot.status !== 'strong_hold')) return;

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

      if (requesterName && holdEntries.length > 0) {
        holdEntries = holdEntries.filter(h => h.name.toLowerCase() !== requesterName.trim().toLowerCase());
        if (holdEntries.length > 0) {
          shouldRelease = false;
          newStatus = plot.status as PlotStatus;
          newHoldBy = JSON.stringify(holdEntries);
          newHoldValidTill = holdEntries.reduce((max, h) => {
            if (!h.till) return max;
            if (!max) return h.till;
            return new Date(h.till) > new Date(max) ? h.till : max;
          }, null as string | null);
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
    await supabase.from('unit_timeline_events').insert({
      plot_id: plotId,
      event_type: 'hold_released',
      title: 'Hold Released',
      description: `Hold released by ${requesterName || 'System'}`,
      created_by: userId,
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
        await supabase.from('unit_timeline_events').insert({
            plot_id: plot.id,
            event_type: 'hold_expired',
            title: 'Hold Expired',
            description: 'Unit hold has expired automatically.',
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
            soldUnits: { label: 'Sold', value: 0, trend: 0, trendDirection: 'neutral' },
            bookedUnits: { label: 'Booked', value: 0, trend: 0, trendDirection: 'neutral' }
        },
        actionTrends: [],
        statusDistribution: [],
        recentActions: []
    } as InventoryDashboardData;

    const targetProjectIds = projectId ? [projectId] : allProjectIds;

    // Status counts
    const { data: plotStatuses } = await supabase
        .from('plots')
        .select('status')
        .in('project_id', targetProjectIds);

    const counts = {
        total: (plotStatuses || []).length || 0,
        available: (plotStatuses || []).filter(p => p.status === 'available').length || 0,
        hold: (plotStatuses || []).filter(p => p.status === 'hold').length || 0,
        strong_hold: (plotStatuses || []).filter(p => p.status === 'strong_hold').length || 0,
        sold: (plotStatuses || []).filter(p => (p.status === 'sold' || p.status === 'registry')).length || 0
    };

    return {
        metrics: {
            totalUnits: { label: 'Total Units', value: counts.total, trend: 0, trendDirection: 'neutral' },
            availableUnits: { label: 'Available', value: counts.available, trend: 0, trendDirection: 'neutral' },
            holdUnits: { label: 'Hold', value: counts.hold, trend: 0, trendDirection: 'neutral' },
            strongHoldUnits: { label: 'Strong Hold', value: counts.strong_hold, trend: 0, trendDirection: 'neutral' },
            soldUnits: { label: 'Sold', value: counts.sold, trend: 0, trendDirection: 'neutral' },
            bookedUnits: { label: 'Booked', value: 0, trend: 0, trendDirection: 'neutral' }
        },
        actionTrends: [],
        statusDistribution: [
            { name: 'Available', value: counts.available, color: '#10B981' },
            { name: 'Hold', value: counts.hold, color: '#F59E0B' },
            { name: 'Strong Hold', value: counts.strong_hold, color: '#EF4444' },
            { name: 'Sold', value: counts.sold, color: '#3B82F6' }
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
    
    let query = supabase
        .from('plots')
        .select(`
            id,
            plot_number,
            project_id,
            status,
            updated_at,
            projects!inner (id, name, organization_id),
            blocks (name)
        `)
        .order('plot_number', { ascending: true });

    if (targetStatus) {
        query = query.eq('status', targetStatus);
    }

    if (projectId) {
        query = query.eq('project_id', projectId);
    }

    if (userRole !== 'administrator' && organizationId) {
        query = query.eq('projects.organization_id', organizationId);
    }

    const { data, error } = await query;
    if (error) throw error;

    return (data || []).map(plot => ({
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
  static async createPlot(projectId: string, data: CreatePlotData, organizationId: string | null, userRole: string) {
    let checkQuery = supabase.from('projects').select('id').eq('id', projectId)
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId)
    }
    const { data: project } = await checkQuery.single()
    if (!project) throw new Error('Project not found or unauthorized')

    const { data: plot, error } = await supabase
      .from('plots')
      .insert({
        ...data,
        project_id: projectId,
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) throw error
    return plot as Plot
  }

  /**
   * Update plot details
   */
  static async updatePlot(plotId: string, data: UpdatePlotData, organizationId: string | null, userRole: string) {
    const { data: plot } = await supabase.from('plots').select('project_id').eq('id', plotId).single()
    if (!plot) throw new Error('Plot not found')

    let checkQuery = supabase.from('projects').select('id').eq('id', plot.project_id)
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId)
    }
    const { data: project } = await checkQuery.single()
    if (!project) throw new Error('Access denied')

    const { data: updatedPlot, error } = await supabase
      .from('plots')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', plotId)
      .select()
      .single()

    if (error) throw error
    return updatedPlot as Plot
  }

  /**
   * Delete a plot
   */
  static async deletePlot(plotId: string, organizationId: string | null, userRole: string) {
    const { data: plot } = await supabase.from('plots').select('project_id').eq('id', plotId).single()
    if (!plot) throw new Error('Plot not found')

    let checkQuery = supabase.from('projects').select('id').eq('id', plot.project_id)
    if (userRole !== 'administrator' && organizationId) {
      checkQuery = checkQuery.eq('organization_id', organizationId)
    }
    const { data: project } = await checkQuery.single()
    if (!project) throw new Error('Access denied')

    const { error } = await supabase.from('plots').delete().eq('id', plotId)
    if (error) throw error
    return { success: true }
  }
}

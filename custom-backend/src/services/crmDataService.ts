import { createClient } from '@supabase/supabase-js';

// Check both VITE_ prefixed (from .env) and non-prefixed (from backend env) versions
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseUrl || !supabaseServiceKey) {
  console.warn('⚠️ Supabase credentials not found. CRM data access will be limited.');
}

const supabase = supabaseUrl && supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey)
  : null;

export const crmDataService = {
  /**
   * Get lead data
   */
  getLeadData: async (leadId: string): Promise<Record<string, unknown> | null> => {
    if (!supabase) {
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('leads')
        .select('*')
        .eq('id', leadId)
        .single();

      if (error) {
        console.error('Error fetching lead data:', error);
        return null;
      }

      return data;
    } catch (error: unknown) { // Changed to unknown
      console.error('Error in getLeadData:', error);
      return null;
    }
  },

  /**
   * Update lead description
   */
  updateLeadDescription: async (
    leadId: string,
    summary: string,
    requirements?: Record<string, unknown>
  ): Promise<boolean> => {
    if (!supabase) {
      return false;
    }

    try {
      // Get current description
      const { data: currentLead } = await supabase
        .from('leads')
        .select('description')
        .eq('id', leadId)
        .single();

      const currentDescription = currentLead?.description || '';

      // Append new summary with timestamp
      const timestamp = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'short',
        timeStyle: 'short'
      });

      let newDescription = currentDescription;
      if (currentDescription) {
        newDescription += '\n\n';
      }
      newDescription += `[AI Call - ${timestamp}]\n${summary.trim()}`;

      if (requirements) {
        const readableLines = Object.entries(requirements)
          .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
          .map(([key, value]) => {
            const label = key
              .replace(/([A-Z])/g, ' $1')
              .replace(/^./, (char) => char.toUpperCase());
            return `${label}: ${String(value)}`;
          });

        if (readableLines.length > 0) {
          newDescription += `\n\nKey points:\n- ${readableLines.join('\n- ')}`;
        }
      }

      // Update lead
      const { error } = await supabase
        .from('leads')
        .update({ description: newDescription })
        .eq('id', leadId);

      if (error) {
        console.error('Error updating lead description:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Error in updateLeadDescription:', error);
      return false;
    }
  },

  /**
   * Get projects data
   */
  getProjectsData: async (organizationToken: string): Promise<Record<string, unknown>[]> => {
    if (!supabase) return [];

    try {
      const orgId = await resolveOrgId(organizationToken);
      if (!orgId) return [];

      const { data, error } = await supabase
        .from('projects')
        .select('id, name, description, address, number_of_plots, is_hidden, logo_url')
        .eq('organization_id', orgId)
        .eq('is_hidden', false)
        .limit(50);

      if (error) {
        console.error('Error fetching projects:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getProjectsData:', error);
      return [];
    }
  },

  /**
   * Get organization-wide inventory overview for quick AI answers.
   */
  getInventoryOverview: async (organizationToken: string): Promise<Record<string, unknown>> => {
    if (!supabase) return {};

    try {
      const projects = await crmDataService.getProjectsData(organizationToken);
      if (!projects.length) {
        return {
          total_projects: 0,
          project_names: [],
          total_units: 0,
          available_units: 0,
          booked_units: 0,
          sold_units: 0,
          hold_units: 0,
          strong_hold_units: 0,
          registry_units: 0,
        };
      }

      const statsList = await Promise.all(
        projects.map((project) => crmDataService.getProjectInventoryStats(project.id as string))
      );

      return {
        total_projects: projects.length,
        project_names: projects.map((project) => String(project.name || 'Unknown')),
        projects: projects.map((project, index) => ({
          id: project.id,
          name: project.name || 'Unknown',
          address: project.address || '',
          total_units: Number(statsList[index]?.total_units || 0),
          available_units: Number(statsList[index]?.available_units || 0),
          booked_units: Number(statsList[index]?.booked_units || 0),
          hold_units: Number(statsList[index]?.hold_units || 0),
          strong_hold_units: Number(statsList[index]?.strong_hold_units || 0),
          registry_units: Number(statsList[index]?.registry_units || 0),
          total_blocks: Number(statsList[index]?.total_blocks || 0),
        })),
        total_units: statsList.reduce((sum, stats) => sum + Number(stats.total_units || 0), 0),
        available_units: statsList.reduce((sum, stats) => sum + Number(stats.available_units || 0), 0),
        booked_units: statsList.reduce((sum, stats) => sum + Number(stats.booked_units || 0), 0),
        sold_units: statsList.reduce((sum, stats) => sum + Number(stats.sold_units || 0), 0),
        hold_units: statsList.reduce((sum, stats) => sum + Number(stats.hold_units || 0), 0),
        strong_hold_units: statsList.reduce((sum, stats) => sum + Number(stats.strong_hold_units || 0), 0),
        registry_units: statsList.reduce((sum, stats) => sum + Number(stats.registry_units || 0), 0),
      };
    } catch (error) {
      console.error('Error in getInventoryOverview:', error);
      return {};
    }
  },

  /**
   * Get project information by name — includes block/unit summary
   */
  getProjectInfo: async (projectName: string, organizationToken: string): Promise<Record<string, unknown> | null> => {
    if (!supabase) return null;

    try {
      const orgId = await resolveOrgId(organizationToken);
      if (!orgId) return null;

      const { data: project, error } = await supabase
        .from('projects')
        .select('*')
        .eq('organization_id', orgId)
        .or(`name.ilike.%${projectName}%,address.ilike.%${projectName}%,description.ilike.%${projectName}%`)
        .eq('is_hidden', false)
        .limit(1)
        .maybeSingle();

      if (error || !project) return null;

      const stats = await crmDataService.getProjectInventoryStats(project.id);
      return {
        ...project,
        display_name: project.name || 'Unknown',
        ...stats,
      };
    } catch (error) {
      console.error('Error in getProjectInfo:', error);
      return null;
    }
  },

  /**
   * Get full inventory stats for a project (blocks, total/available/sold units)
   */
  getProjectInventoryStats: async (projectId: string): Promise<Record<string, unknown>> => {
    if (!supabase) return {};

    try {
      const [blocksRes, plotsRes] = await Promise.all([
        supabase.from('blocks').select('id, name, number_of_plots, grid_rows, grid_cols').eq('project_id', projectId),
        supabase.from('plots').select('id, status, block_id, plot_number, plot_size, price, unit_description').eq('project_id', projectId),
      ]);

      const blocks = blocksRes.data || [];
      const plots = plotsRes.data || [];

      const total = plots.length;
      const available = plots.filter(p => p.status === 'available').length;
      const booked = plots.filter(p => p.status === 'sold' || p.status === 'booked').length;
      const sold = booked;
      const hold = plots.filter(p => p.status === 'hold').length;
      const strongHold = plots.filter(p => p.status === 'strong_hold').length;
      const registry = plots.filter(p => p.status === 'registry').length;
      const resell = plots.filter(p => p.status === 'resell').length;
      const empty = plots.filter(p => p.status === 'empty').length;

      const blockSummary = blocks.map(b => {
        const blockPlots = plots.filter(p => p.block_id === b.id);
        return {
          block_id: b.id,
          block_name: b.name,
          configured_units: b.number_of_plots,
          grid_rows: b.grid_rows,
          grid_cols: b.grid_cols,
          total_units: blockPlots.length,
          available: blockPlots.filter(p => p.status === 'available').length,
          booked: blockPlots.filter(p => p.status === 'sold' || p.status === 'booked').length,
          hold: blockPlots.filter(p => p.status === 'hold').length,
          strong_hold: blockPlots.filter(p => p.status === 'strong_hold').length,
          registry: blockPlots.filter(p => p.status === 'registry').length,
        };
      });

      const prices = plots.filter(p => p.price).map(p => Number(p.price));
      const minPrice = prices.length > 0 ? Math.min(...prices) : null;
      const maxPrice = prices.length > 0 ? Math.max(...prices) : null;

      return {
        total_blocks: blocks.length,
        total_units: total,
        available_units: available,
        booked_units: booked,
        sold_units: sold,
        hold_units: hold,
        strong_hold_units: strongHold,
        registry_units: registry,
        empty_units: empty,
        resell_units: resell,
        price_range: minPrice && maxPrice ? { min: minPrice, max: maxPrice } : null,
        blocks: blockSummary,
        sample_available_units: plots
          .filter((plot) => plot.status === 'available')
          .slice(0, 10)
          .map((plot) => ({
            plot_number: plot.plot_number,
            plot_size: plot.plot_size,
            price: plot.price,
            description: plot.unit_description,
            block_name: blocks.find((block) => block.id === plot.block_id)?.name || null,
          })),
      };
    } catch (error) {
      console.error('Error in getProjectInventoryStats:', error);
      return {};
    }
  },

  /**
   * Search available units across all projects for an organization
   */
  searchAvailableProperties: async (
    organizationToken: string,
    filters: { minBudget?: number; maxBudget?: number; propertyType?: string; bedrooms?: string }
  ): Promise<Record<string, unknown>[]> => {
    if (!supabase) return [];

    try {
      const orgId = await resolveOrgId(organizationToken);
      if (!orgId) return [];

      const { data: projects } = await supabase
        .from('projects')
        .select('id, name, description, address')
        .eq('organization_id', orgId)
        .eq('is_hidden', false);

      if (!projects || projects.length === 0) return [];

      const projectIds = projects.map(p => p.id);

      let query = supabase
        .from('plots')
        .select('id, plot_number, plot_size, price, status, unit_description, project_id, block_id')
        .in('project_id', projectIds)
        .eq('status', 'available');

      if (filters.minBudget) query = query.gte('price', filters.minBudget);
      if (filters.maxBudget) query = query.lte('price', filters.maxBudget);

      const { data: plots } = await query.limit(50);
      if (!plots || plots.length === 0) return [];

      const { data: blocks } = await supabase
        .from('blocks')
        .select('id, name')
        .in('project_id', projectIds);

      const projectMap = new Map(projects.map(p => [p.id, p]));
      const blockMap = new Map((blocks || []).map(block => [block.id, block.name]));

      const normalizedType = filters.propertyType?.toLowerCase().trim();

      return plots
        .filter((plot) => {
          if (!normalizedType) return true;
          const haystack = [
            plot.plot_size,
            plot.unit_description,
            blockMap.get(plot.block_id),
            projectMap.get(plot.project_id)?.name,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(normalizedType);
        })
        .slice(0, 20)
        .map(plot => ({
          unit_number: plot.plot_number,
          size: plot.plot_size,
          price: plot.price,
          description: plot.unit_description,
          block_name: blockMap.get(plot.block_id) || null,
          project_name: projectMap.get(plot.project_id)?.name || 'Unknown',
          project_address: projectMap.get(plot.project_id)?.address || '',
        }));
    } catch (error) {
      console.error('Error in searchAvailableProperties:', error);
      return [];
    }
  },

  /**
   * Check unit availability for a specific project
   */
  getBlockUnits: async (
    projectId: string,
    blockName: string
  ): Promise<Record<string, unknown>> => {
    if (!supabase) return { error: 'Database not configured' };

    try {
      const { data: project } = await supabase
        .from('projects')
        .select('name')
        .eq('id', projectId)
        .single();

      const { data: blocks } = await supabase
        .from('blocks')
        .select('id, name, number_of_plots')
        .eq('project_id', projectId);

      const matchedBlock = (blocks || []).find(
        (b) => b.name.toLowerCase().includes(blockName.toLowerCase())
      );

      if (!matchedBlock) {
        const allNames = (blocks || []).map((b) => b.name);
        return {
          error: `Block "${blockName}" not found`,
          available_blocks: allNames,
          project_name: project?.name || 'Unknown',
        };
      }

      const { data: plots } = await supabase
        .from('plots')
        .select('id, plot_number, plot_size, price, status, unit_description, width, length, dimension_unit')
        .eq('block_id', matchedBlock.id)
        .order('plot_number', { ascending: true });

      const allPlots = plots || [];
      const statusCounts: Record<string, number> = {};
      for (const p of allPlots) {
        const s = p.status || 'unknown';
        statusCounts[s] = (statusCounts[s] || 0) + 1;
      }

      return {
        project_name: project?.name || 'Unknown',
        block_name: matchedBlock.name,
        configured_units: matchedBlock.number_of_plots,
        total_units: allPlots.length,
        status_breakdown: statusCounts,
        units: allPlots.map((p) => ({
          unit_number: p.plot_number,
          status: p.status,
          size: p.plot_size,
          price: p.price,
          description: p.unit_description,
          width: p.width,
          length: p.length,
          dimension_unit: p.dimension_unit,
        })),
      };
    } catch (error) {
      console.error('Error in getBlockUnits:', error);
      return { error: 'Failed to fetch block units' };
    }
  },

  checkUnitAvailability: async (
    projectId: string,
    unitType?: string
  ): Promise<Record<string, unknown>> => {
    if (!supabase) return { error: 'Database not configured' };

    try {
      const query = supabase
        .from('plots')
        .select('id, plot_number, plot_size, price, status, unit_description, block_id')
        .eq('project_id', projectId)
        .eq('status', 'available');

      const { data: plots } = await query.limit(30);

      const { data: project } = await supabase
        .from('projects')
        .select('name')
        .eq('id', projectId)
        .single();

      const { data: blocks } = await supabase
        .from('blocks')
        .select('id, name')
        .eq('project_id', projectId);

      const blockMap = new Map((blocks || []).map((block) => [block.id, block.name]));
      const normalizedType = unitType?.toLowerCase().trim();
      const filteredPlots = (plots || []).filter((plot) => {
        if (!normalizedType) return true;
        return [plot.plot_size, plot.unit_description, blockMap.get(plot.block_id)]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(normalizedType);
      });

      return {
        project_name: project?.name || 'Unknown',
        available_units: filteredPlots.length,
        units: filteredPlots.map(p => ({
          unit_number: p.plot_number,
          size: p.plot_size,
          price: p.price,
          description: p.unit_description,
          block_name: blockMap.get(p.block_id) || null,
        })),
      };
    } catch (error) {
      console.error('Error in checkUnitAvailability:', error);
      return { error: 'Failed to check availability' };
    }
  },
};

async function resolveOrgId(organizationToken: string): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase
    .from('users')
    .select('id')
    .or(`organization_token.eq.${organizationToken},callerdesk_token.eq.${organizationToken}`)
    .eq('role', 'organization')
    .limit(1)
    .maybeSingle();
  return data?.id || null;
}

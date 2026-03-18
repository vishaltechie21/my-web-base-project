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
        .select('id, name, project_name, description, address, number_of_plots, status')
        .eq('organization_id', orgId)
        .eq('status', 'active')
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
          sold_units: 0,
          hold_units: 0,
        };
      }

      const statsList = await Promise.all(
        projects.map((project) => crmDataService.getProjectInventoryStats(project.id as string))
      );

      return {
        total_projects: projects.length,
        project_names: projects.map((project) => project.name || project.project_name || 'Unknown'),
        total_units: statsList.reduce((sum, stats) => sum + Number(stats.total_units || 0), 0),
        available_units: statsList.reduce((sum, stats) => sum + Number(stats.available_units || 0), 0),
        sold_units: statsList.reduce((sum, stats) => sum + Number(stats.sold_units || 0), 0),
        hold_units: statsList.reduce((sum, stats) => sum + Number(stats.hold_units || 0), 0),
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
        .or(`name.ilike.%${projectName}%,project_name.ilike.%${projectName}%`)
        .eq('status', 'active')
        .limit(1)
        .single();

      if (error || !project) return null;

      const stats = await crmDataService.getProjectInventoryStats(project.id);
      return { ...project, ...stats };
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
        supabase.from('blocks').select('id, name, number_of_plots').eq('project_id', projectId),
        supabase.from('plots').select('id, status, block_id, plot_number, plot_size, price').eq('project_id', projectId),
      ]);

      const blocks = blocksRes.data || [];
      const plots = plotsRes.data || [];

      const total = plots.length;
      const available = plots.filter(p => p.status === 'available').length;
      const sold = plots.filter(p => p.status === 'sold').length;
      const hold = plots.filter(p => p.status === 'hold' || p.status === 'strong_hold').length;
      const registry = plots.filter(p => p.status === 'registry').length;

      const blockSummary = blocks.map(b => {
        const blockPlots = plots.filter(p => p.block_id === b.id);
        return {
          block_name: b.name,
          total_units: blockPlots.length,
          available: blockPlots.filter(p => p.status === 'available').length,
          sold: blockPlots.filter(p => p.status === 'sold').length,
          hold: blockPlots.filter(p => p.status === 'hold' || p.status === 'strong_hold').length,
        };
      });

      const prices = plots.filter(p => p.price).map(p => Number(p.price));
      const minPrice = prices.length > 0 ? Math.min(...prices) : null;
      const maxPrice = prices.length > 0 ? Math.max(...prices) : null;

      return {
        total_blocks: blocks.length,
        total_units: total,
        available_units: available,
        sold_units: sold,
        hold_units: hold,
        registry_units: registry,
        price_range: minPrice && maxPrice ? { min: minPrice, max: maxPrice } : null,
        blocks: blockSummary,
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
        .eq('status', 'active');

      if (!projects || projects.length === 0) return [];

      const projectIds = projects.map(p => p.id);

      let query = supabase
        .from('plots')
        .select('id, plot_number, plot_size, price, status, unit_description, project_id, block_id')
        .in('project_id', projectIds)
        .eq('status', 'available');

      if (filters.minBudget) query = query.gte('price', filters.minBudget);
      if (filters.maxBudget) query = query.lte('price', filters.maxBudget);

      const { data: plots } = await query.limit(20);
      if (!plots || plots.length === 0) return [];

      const projectMap = new Map(projects.map(p => [p.id, p]));

      return plots.map(plot => ({
        unit_number: plot.plot_number,
        size: plot.plot_size,
        price: plot.price,
        description: plot.unit_description,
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
  checkUnitAvailability: async (
    projectId: string,
    unitType?: string
  ): Promise<Record<string, unknown>> => {
    if (!supabase) return { error: 'Database not configured' };

    try {
      let query = supabase
        .from('plots')
        .select('id, plot_number, plot_size, price, status, unit_description, block_id')
        .eq('project_id', projectId)
        .eq('status', 'available');

      if (unitType) {
        query = query.ilike('plot_size', `%${unitType}%`);
      }

      const { data: plots } = await query.limit(30);

      const { data: project } = await supabase
        .from('projects')
        .select('name')
        .eq('id', projectId)
        .single();

      return {
        project_name: project?.name || 'Unknown',
        available_units: (plots || []).length,
        units: (plots || []).map(p => ({
          unit_number: p.plot_number,
          size: p.plot_size,
          price: p.price,
          description: p.unit_description,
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

import { createClient } from '@supabase/supabase-js';
import { FIRST_STAGE, stageWithoutUnits } from './dealStageRules.js';
import { DealStageService } from './dealStageService.js';

// Check both VITE_ prefixed (from .env) and non-prefixed (from backend env) versions
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseUrl || !supabaseServiceKey) {
  console.warn('⚠️ Supabase credentials not found. CRM data access will be limited.');
}

const supabase = supabaseUrl && supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey)
  : null;

const AVAILABLE_PLOT_STATUS = 'available';

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseAreaSqYard(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim().toLowerCase();
  if (!raw) return null;

  const numericMatch = raw.match(/-?\d+(\.\d+)?/);
  if (!numericMatch) return null;

  const parsed = Number(numericMatch[0]);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  if (raw.includes('sq ft') || raw.includes('sqft') || raw.includes('square feet') || raw.includes('square foot')) {
    return parsed / 9;
  }

  if (raw.includes('acre')) {
    return parsed * 4840;
  }

  if (raw.includes('sq yd') || raw.includes('sqyd') || raw.includes('square yard') || raw.includes('square yards') || raw.includes('gaj') || raw.includes('gaz')) {
    return parsed;
  }

  return parsed;
}

function parseRequestedAreaSqYard(value: unknown): number | null {
  return parseAreaSqYard(value);
}

function enrichUnitBudget<T extends { plot_size?: unknown; price?: unknown }>(unit: T): T & {
  area_sq_yard: number | null;
  rate_per_sq_yard: number | null;
  estimated_total_budget: number | null;
} {
  const areaSqYard = parseAreaSqYard(unit.plot_size);
  const ratePerSqYard = toNumber(unit.price);
  const estimatedTotalBudget = areaSqYard !== null && ratePerSqYard !== null
    ? Math.round(areaSqYard * ratePerSqYard)
    : null;

  return {
    ...unit,
    area_sq_yard: areaSqYard,
    rate_per_sq_yard: ratePerSqYard,
    estimated_total_budget: estimatedTotalBudget,
  };
}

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
          total_blocks: Number(statsList[index]?.total_blocks || 0),
          rate_per_sq_yard_range: statsList[index]?.rate_per_sq_yard_range || null,
        })),
        total_units: statsList.reduce((sum, stats) => sum + Number(stats.total_units || 0), 0),
        available_units: statsList.reduce((sum, stats) => sum + Number(stats.available_units || 0), 0),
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
      // Fetch blocks and plots with pagination support for large projects
      const blocksRes = await supabase.from('blocks').select('id, name, number_of_plots, grid_rows, grid_cols').eq('project_id', projectId);

      // Fetch plots with pagination if needed
      let allPlots: any[] = [];

      // Get count first to determine if pagination is needed
      const { count: totalPlotsCount } = await supabase
        .from('plots')
        .select('*', { count: 'exact', head: true })
        .eq('project_id', projectId);

      if (totalPlotsCount && totalPlotsCount > 1000) {
        // Use pagination for large projects
        let from = 0;
        const batchSize = 1000;
        let hasMore = true;

        while (hasMore) {
          const { data: plotBatch } = await supabase
            .from('plots')
            .select('id, status, block_id, plot_number, plot_size, price, unit_description')
            .eq('project_id', projectId)
            .range(from, from + batchSize - 1)
            .order('created_at', { ascending: true });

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
        const plotsRes = await supabase.from('plots').select('id, status, block_id, plot_number, plot_size, price, unit_description').eq('project_id', projectId);
        allPlots = plotsRes.data || [];
      }

      const blocks = blocksRes.data || [];
      const plots = allPlots;

      const total = plots.length;
      const availablePlots = plots.filter(p => p.status === AVAILABLE_PLOT_STATUS);
      const available = availablePlots.length;

      const blockSummary = blocks.map(b => {
        const blockPlots = plots.filter(p => p.block_id === b.id);
        return {
          block_id: b.id,
          block_name: b.name,
          configured_units: b.number_of_plots,
          grid_rows: b.grid_rows,
          grid_cols: b.grid_cols,
          total_units: blockPlots.length,
          available: blockPlots.filter(p => p.status === AVAILABLE_PLOT_STATUS).length,
        };
      });

      const prices = availablePlots
        .map(p => toNumber(p.price))
        .filter((price): price is number => price !== null);
      const minPrice = prices.length > 0 ? Math.min(...prices) : null;
      const maxPrice = prices.length > 0 ? Math.max(...prices) : null;

      return {
        total_blocks: blocks.length,
        total_units: total,
        available_units: available,
        rate_per_sq_yard_range: minPrice !== null && maxPrice !== null ? { min: minPrice, max: maxPrice } : null,
        blocks: blockSummary,
        sample_available_units: availablePlots
          .slice(0, 10)
          .map((plot) => ({
            ...enrichUnitBudget({
              plot_number: plot.plot_number,
              plot_size: plot.plot_size,
              price: plot.price,
            }),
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

      const query = supabase
        .from('plots')
        .select('id, plot_number, plot_size, price, status, unit_description, project_id, block_id')
        .in('project_id', projectIds)
        .eq('status', AVAILABLE_PLOT_STATUS);

      const { data: plots } = await query.limit(50);
      if (!plots || plots.length === 0) return [];

      const { data: blocks } = await supabase
        .from('blocks')
        .select('id, name')
        .in('project_id', projectIds);

      const projectMap = new Map(projects.map(p => [p.id, p]));
      const blockMap = new Map((blocks || []).map(block => [block.id, block.name]));

      const normalizedType = filters.propertyType?.toLowerCase().trim();
      const requestedAreaSqYard = parseRequestedAreaSqYard(filters.propertyType);
      const enrichedPlots = plots.map((plot) => enrichUnitBudget(plot));
      type EnrichedPlot = (typeof enrichedPlots)[number];

      const matchesBudget = (plot: EnrichedPlot) => {
        if (filters.maxBudget && (plot.estimated_total_budget === null || plot.estimated_total_budget > filters.maxBudget)) {
          return false;
        }
        if (filters.minBudget && plot.estimated_total_budget !== null && plot.estimated_total_budget >= filters.minBudget) {
          return true;
        }
        // Do not exclude cheaper units when the lead budget is higher than available stock.
        return !filters.minBudget;
      };

      const matchesAreaOrType = (plot: EnrichedPlot) => {
        if (requestedAreaSqYard !== null) {
          if (plot.area_sq_yard === null) return false;
          const tolerance = Math.max(10, requestedAreaSqYard * 0.15);
          return Math.abs(plot.area_sq_yard - requestedAreaSqYard) <= tolerance;
        }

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
      };

      let matchedPlots = enrichedPlots
        .filter((plot) => matchesBudget(plot) && matchesAreaOrType(plot));

      // If the lead's lower budget expectation is above current stock,
      // still show valid affordable options instead of saying nothing is available.
      if (matchedPlots.length === 0) {
        matchedPlots = enrichedPlots.filter((plot) => {
          if (filters.maxBudget && (plot.estimated_total_budget === null || plot.estimated_total_budget > filters.maxBudget)) {
            return false;
          }
          return matchesAreaOrType(plot);
        });
      }

      return matchedPlots
        .slice(0, 20)
        .map(plot => ({
          unit_number: plot.plot_number,
          size: plot.plot_size,
          rate_per_sq_yard: plot.rate_per_sq_yard,
          estimated_total_budget: plot.estimated_total_budget,
          area_sq_yard: plot.area_sq_yard,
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
      const availablePlots = allPlots.filter((plot) => plot.status === AVAILABLE_PLOT_STATUS);

      return {
        project_name: project?.name || 'Unknown',
        block_name: matchedBlock.name,
        configured_units: matchedBlock.number_of_plots,
        total_units: allPlots.length,
        available_units: availablePlots.length,
        units: availablePlots.map((p) => ({
          unit_number: p.plot_number,
          size: p.plot_size,
          rate_per_sq_yard: toNumber(p.price),
          estimated_total_budget: enrichUnitBudget(p).estimated_total_budget,
          area_sq_yard: enrichUnitBudget(p).area_sq_yard,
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
        .eq('status', AVAILABLE_PLOT_STATUS);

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
      const requestedAreaSqYard = parseRequestedAreaSqYard(unitType);
      const filteredPlots = (plots || []).map((plot) => enrichUnitBudget(plot)).filter((plot) => {
        if (requestedAreaSqYard !== null) {
          if (plot.area_sq_yard === null) return false;
          const tolerance = Math.max(10, requestedAreaSqYard * 0.15);
          return Math.abs(plot.area_sq_yard - requestedAreaSqYard) <= tolerance;
        }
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
        note: 'Only currently available units are shown.',
        units: filteredPlots.map(p => {
          return {
            unit_number: p.plot_number,
            size: p.plot_size,
            rate_per_sq_yard: p.rate_per_sq_yard,
            estimated_total_budget: p.estimated_total_budget,
            area_sq_yard: p.area_sq_yard,
            description: p.unit_description,
            block_name: blockMap.get(p.block_id) || null,
          };
        }),
      };
    } catch (error) {
      console.error('Error in checkUnitAvailability:', error);
      return { error: 'Failed to check availability' };
    }
  },

  scheduleSiteVisitAndConvertLead: async (
    leadId: string,
    payload: {
      date: string;
      time: string;
      projectInterested?: string;
      numberOfVisitors?: number;
      message?: string;
    }
  ): Promise<Record<string, unknown>> => {
    if (!supabase) return { success: false, error: 'Database not configured' };

    try {
      const { data: lead, error: leadError } = await supabase
        .from('leads')
        .select('id, full_name, organization_id, assigned_to, is_deal, deal_stage, project_interested')
        .eq('id', leadId)
        .single();

      if (leadError || !lead) {
        return { success: false, error: 'Lead not found' };
      }

      const updatePayload: Record<string, unknown> = {
        subsource: 'Site Visit',
        date: payload.date,
        time: payload.time,
      };

      if (payload.projectInterested) {
        updatePayload.project_interested = payload.projectInterested;
      }
      if (payload.numberOfVisitors !== undefined) {
        updatePayload.number_of_visitor = payload.numberOfVisitors;
      }
      if (payload.message) {
        updatePayload.message = payload.message;
      }
      if (!lead.is_deal) {
        updatePayload.is_deal = true;
      }
      if (!lead.deal_stage || lead.deal_stage === FIRST_STAGE) {
        updatePayload.deal_stage = stageWithoutUnits(await DealStageService.getStages(lead.organization_id));
      }

      const { error: updateError } = await supabase
        .from('leads')
        .update(updatePayload)
        .eq('id', leadId);

      if (updateError) {
        return { success: false, error: updateError.message };
      }

      const visitDescription = [
        `Site visit scheduled for ${payload.date} ${payload.time}.`,
        payload.projectInterested ? `Project: ${payload.projectInterested}.` : '',
        payload.numberOfVisitors !== undefined ? `Visitors: ${payload.numberOfVisitors}.` : '',
        payload.message ? `Notes: ${payload.message}` : '',
      ].filter(Boolean).join(' ');

      await supabase.from('timeline_events').insert({
        lead_id: leadId,
        organization_id: lead.organization_id,
        agent_id: lead.assigned_to || null,
        event_type: 'meeting',
        event_subtype: 'meeting_scheduled',
        title: 'Site Visit Scheduled',
        description: visitDescription,
        metadata: {
          meeting_type: 'site_visit',
          meeting_date: payload.date,
          meeting_time: payload.time,
          project_interested: payload.projectInterested || lead.project_interested || null,
          number_of_visitor: payload.numberOfVisitors ?? null,
          notes: payload.message || null,
          converted_to_deal: true,
        },
        priority: 'high',
        event_date: new Date().toISOString(),
      });

      return {
        success: true,
        message: 'Site visit created and lead converted to deal successfully.',
        leadId,
        deal_stage: updatePayload.deal_stage || lead.deal_stage,
      };
    } catch (error) {
      console.error('Error in scheduleSiteVisitAndConvertLead:', error);
      return { success: false, error: 'Failed to schedule site visit' };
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

import { supabase } from '../../../supabase/lib/supabase'
import type { Json } from '../../../supabase/types/database.types'
import type { CrmUserProfile } from '../types/user'
import type {
  Project,
  Block,
  Plot,
  PlotHoldCleanupInput,
  ProjectWithPlots,
  CreateProjectData,
  UpdateProjectData,
  CreatePlotData,
  UpdatePlotData,
  CreateBlockData,
  UpdateBlockData,
  HoldEntry,
  OverdueUnit,
  PlotStatus
} from '../types/project'
import { unitTimelineService } from './unitTimelineService'
import { timelineService } from './timelineService'
import { unitReleaseRequestService } from './unitReleaseRequestService'
import { NotificationService } from './notificationService'
import { UI_TERMINOLOGY } from '../constants/terminology'
import { UploadService } from './uploadService'
import { metaSocket } from '../lib/socket'

type TimelineChangeType = 'status' | 'hold_released' | 'hold_assigned' | 'hold_reassigned' | 'price' | 'sold' | 'registry' | 'other'
type TimelineChangeData = Record<string, Json | undefined>

interface TimelineChange {
  type: TimelineChangeType
  data: TimelineChangeData
}

export class ProjectService {
  /**
   * Calculate grid dimensions for projects without blocks
   * Returns dimensions that result in approximately number_of_plots total cells
   */
  private static calculateGridDimensions(numPlots: number): { rows: number; cols: number } {
    if (numPlots <= 0) return { rows: 0, cols: 0 }
    // Calculate square-ish grid: rows = sqrt(numPlots), cols = ceil(numPlots/rows)
    const rows = Math.ceil(Math.sqrt(numPlots))
    const cols = Math.ceil(numPlots / rows)
    return { rows, cols }
  }

  /**
   * Validate blocks before creating a project
   */
  private static validateBlocksForProjectCreation(blocks: CreateBlockData[], totalPlots: number) {
    if (!blocks.length) {
      return
    }

    if (totalPlots <= 0) {
      throw new Error('Enter a valid total number of plots before adding blocks')
    }

    const totalBlockPlots = blocks.reduce((sum, block) => sum + (block.number_of_plots || 0), 0)
    if (totalBlockPlots !== totalPlots) {
      throw new Error(
        `Sum of plots across all blocks (${totalBlockPlots}) must match the total number of plots (${totalPlots})`
      )
    }

    const seenNames = new Set<string>()
    blocks.forEach(block => {
      const trimmedName = block.name?.trim()
      if (!trimmedName) {
        throw new Error('Each block/sector must have a name')
      }

      const normalizedName = trimmedName.toLowerCase()
      if (seenNames.has(normalizedName)) {
        throw new Error(`Duplicate block/sector name detected: "${trimmedName}". Names must be unique.`)
      }
      seenNames.add(normalizedName)

      if (!block.number_of_plots || block.number_of_plots < 1) {
        throw new Error(`Block "${trimmedName}" must have at least 1 plot`)
      }

      if (!block.grid_rows || block.grid_rows < 1) {
        throw new Error(`Block "${trimmedName}" must have at least 1 grid row`)
      }

      if (!block.grid_cols || block.grid_cols < 1) {
        throw new Error(`Block "${trimmedName}" must have at least 1 grid column`)
      }

      const capacity = block.grid_rows * block.grid_cols
      if (capacity < block.number_of_plots) {
        throw new Error(
          `Grid capacity for block "${trimmedName}" (${capacity}) must be at least equal to the number of plots (${block.number_of_plots})`
        )
      }
    })
  }
  /**
   * Get organization ID from user profile
   * For organizations: use their own ID
   * For managers/agents: use their organization_id
   */
  private static getOrganizationId(user: CrmUserProfile): string | null {
    if (user.role === 'organization') {
      return user.id
    }
    return user.organization_id
  }

  /**
   * Get all projects for an organization based on logged-in user
   * For agents: Only returns projects assigned to them via project_agents table
   * For organizations/managers: Returns all organization projects
   */
  static async getProjects(user: CrmUserProfile, includeHidden = false): Promise<Project[]> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // If user is an agent, filter by assigned projects
      if (user.role === 'agent') {
        // First get project IDs assigned to this agent
        const { data: assignments, error: assignmentsError } = await supabase
          .from('project_agents')
          .select('project_id')
          .eq('agent_id', user.id)
          .eq('is_active', true)

        if (assignmentsError) {
          console.error('Error fetching project assignments:', assignmentsError)
          throw new Error(`Failed to fetch project assignments: ${assignmentsError.message}`)
        }

        const projectIds = (assignments || []).map(a => a.project_id)

        // If no assignments, return empty array
        if (projectIds.length === 0) {
          return []
        }

        // Get projects for these IDs that belong to the organization
        let agentQuery = supabase
          .from('projects')
          .select('*')
          .eq('organization_id', organizationId)
          .in('id', projectIds)

        if (!includeHidden) {
          agentQuery = agentQuery.or('is_hidden.is.null,is_hidden.eq.false')
        }

        const { data, error } = await agentQuery
          .order('created_at', { ascending: false })

        if (error) {
          console.error('Error fetching projects for agent:', error)
          throw new Error(`Failed to fetch projects: ${error.message}`)
        }

        const projects = (data as Project[]) || []
        return includeHidden ? projects : projects.filter(p => p.is_hidden !== true)
      }

      // For organizations/managers/administrators
      let query = supabase
        .from('projects')
        .select('*')

      if (!isAdministrator) {
        query = query.eq('organization_id', organizationId)
      }

      if (!includeHidden) {
        query = query.or('is_hidden.is.null,is_hidden.eq.false')
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching projects:', error)
        throw new Error(`Failed to fetch projects: ${error.message}`)
      }

      const projects = (data as Project[]) || []
      return includeHidden ? projects : projects.filter(p => p.is_hidden !== true)
    } catch (error) {
      console.error('Error in getProjects:', error)
      throw error
    }
  }

  /**
   * Get all projects for a specific organization ID
   * Used by administrators when viewing inventory for an organization
   */
  static async getProjectsForOrganizationId(organizationId: string, includeHidden = false): Promise<Project[]> {
    try {
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      let query = supabase
        .from('projects')
        .select('*')
        .eq('organization_id', organizationId)

      if (!includeHidden) {
        query = query.or('is_hidden.is.null,is_hidden.eq.false')
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching projects for organization:', error)
        throw new Error(`Failed to fetch projects: ${error.message}`)
      }

      const projects = (data as Project[]) || []
      return includeHidden ? projects : projects.filter(p => p.is_hidden !== true)
    } catch (error) {
      console.error('Error in getProjectsForOrganizationId:', error)
      throw error
    }
  }

  /**
   * Get a single project with all its plots
   */
  static async getProject(projectId: string, user: CrmUserProfile): Promise<ProjectWithPlots> {
    try {
      // Administrators can view any project's inventory irrespective of organization
      let projectQuery = supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)

      if (user.role !== 'administrator') {
        const organizationId = this.getOrganizationId(user)
        if (!organizationId) {
          throw new Error('Organization ID not found')
        }
        projectQuery = projectQuery.eq('organization_id', organizationId)
      }

      const { data: projectData, error: projectError } = await projectQuery.single()

      if (projectError) {
        console.error('Error fetching project:', projectError)
        throw new Error(`Failed to fetch project: ${projectError.message}`)
      }

      if (!projectData) {
        throw new Error('Project not found')
      }

      // Fetch plots for this project - use pagination to handle large datasets
      // Supabase has a default limit of 1000 rows, so we need to fetch in batches
      let allPlots: Plot[] = []
      let hasMore = true
      let offset = 0
      const batchSize = 1000

      while (hasMore) {
        const { data: plotsBatch, error: plotsError } = await supabase
          .from('plots')
          .select('*')
          .eq('project_id', projectId)
          .order('created_at', { ascending: true })
          .range(offset, offset + batchSize - 1)

        if (plotsError) {
          console.error('Error fetching plots:', plotsError)
          throw new Error(`Failed to fetch plots: ${plotsError.message}`)
        }

        if (plotsBatch && plotsBatch.length > 0) {
          allPlots = [...allPlots, ...(plotsBatch as Plot[])]
          offset += batchSize
          hasMore = plotsBatch.length === batchSize
        } else {
          hasMore = false
        }
      }

      const plotsData = allPlots

      const cleanupPromises = this.cleanupExpiredHolds(plotsData)
      if (cleanupPromises.length > 0) {
        Promise.all(cleanupPromises).catch(err => console.error('Error cleaning up expired holds:', err))
      }

      // Fetch blocks for this project (empty array for backward compatibility)
      const { data: blocksData, error: blocksError } = await supabase
        .from('blocks')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true })

      // Don't throw error if blocks table doesn't exist yet (backward compatibility)
      // This allows the code to work before migration is applied
      if (blocksError && blocksError.code !== '42P01') {
        console.error('Error fetching blocks:', blocksError)
      }

      return {
        ...(projectData as Project),
        plots: (plotsData as Plot[]) || [],
        blocks: (blocksData as Block[]) || [],
        assigned_agents: []
      }
    } catch (error) {
      console.error('Error in getProject:', error)
      throw error
    }
  }

  /**
   * Get overdue strong hold units for the current user
   */
  static async getOverdueUnits(user: CrmUserProfile): Promise<OverdueUnit[]> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      const now = new Date().toISOString()
      let query

      // If agent, filter by hold_by. Logic checks if the user is holding it (by ID or Name).
      if (user.role === 'agent') {
        const nameFilter = user.name ? `,hold_by.eq."${user.name}"` : '';
        query = supabase
          .from('plots')
          .select(`
            *,
            projects (id, name),
            blocks (id, name),
            leads:leads!plot_id (id, full_name, deal_stage)
          `)
          .eq('status', 'strong_hold')
          .lt('hold_valid_till', now)
          .or(`hold_by.eq.${user.id}${nameFilter}`)
      } else {
        // For manager/organization/administrator, fetch overdue strong holds
        query = supabase
          .from('plots')
          .select(`
            *,
            projects!inner (id, name, organization_id),
            blocks (id, name),
            leads:leads!plot_id (id, full_name, deal_stage)
          `)
          .eq('status', 'strong_hold')
          .lt('hold_valid_till', now)

        if (!isAdministrator) {
          query = query.eq('projects.organization_id', organizationId)
        }
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching overdue units query:', error)
        throw new Error(`Failed to fetch overdue units: ${error.message}`)
      }

      return (data || []) as unknown as OverdueUnit[]
    } catch (error) {
      console.error('Error in getOverdueUnits:', error)
      throw error
    }
  }

  /**
   * Create a new project (no plots initialized - grid starts empty)
   */
  static async createProject(data: CreateProjectData, user: CrmUserProfile): Promise<Project> {
    try {
      const isAdministrator = user.role === 'administrator'
      // If administrator, should we require an organization_id in the payload?
      // For now, let's assume administrators can only create projects if they are in an organization context
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : (data as CreateProjectData & { organization_id?: string }).organization_id

      if (!organizationId) {
        throw new Error('Organization ID not found. Administrators must provide an organization_id.')
      }

      // Only organizations and administrators can create projects
      if (user.role !== 'organization' && !isAdministrator) {
        throw new Error('Only organizations and administrators can create projects')
      }

      // Validate number_of_plots
      if (!data.number_of_plots || data.number_of_plots < 1 || data.number_of_plots === 0) {
        throw new Error('Number of plots must be at least 1')
      }

      const blocksPayload = data.blocks || []
      if (blocksPayload.length > 0) {
        this.validateBlocksForProjectCreation(blocksPayload, data.number_of_plots)
      }

      const { data: projectData, error } = await supabase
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
        .single()

      if (error) {
        console.error('Error creating project:', error)
        throw new Error(`Failed to create project: ${error.message}`)
      }

      if (!projectData) {
        throw new Error('Failed to create project')
      }

      // If blocks were provided, create them sequentially
      if (blocksPayload.length > 0) {
        for (const block of blocksPayload) {
          await this.createBlock(projectData.id, block, user)
        }
      }

      return projectData as Project
    } catch (error) {
      console.error('Error in createProject:', error)
      throw error
    }
  }

  /**
   * Update project details
   */
  static async updateProject(
    projectId: string,
    data: UpdateProjectData,
    user: CrmUserProfile
  ): Promise<Project> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Only organizations and administrators can update projects
      if (user.role !== 'organization' && !isAdministrator) {
        throw new Error('Only organizations and administrators can update projects')
      }

      // Validate number_of_plots if it's being updated
      if (data.number_of_plots !== undefined && (data.number_of_plots < 1 || data.number_of_plots === 0)) {
        throw new Error('Number of plots must be at least 1')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: existingProject } = await projectCheckQuery.single()

      if (!existingProject) {
        throw new Error('Project not found or access denied')
      }

      const updateQuery = supabase
        .from('projects')
        .update({
          ...data,
          updated_at: new Date().toISOString()
        })
        .eq('id', projectId)

      if (!isAdministrator) {
        updateQuery.eq('organization_id', organizationId)
      }

      const { data: projectData, error } = await updateQuery
        .select()
        .single()

      if (error) {
        console.error('Error updating project:', error)
        throw new Error(`Failed to update project: ${error.message}`)
      }

      if (!projectData) {
        throw new Error('Failed to update project')
      }

      return projectData as Project
    } catch (error) {
      console.error('Error in updateProject:', error)
      throw error
    }
  }

  /**
   * Upload logo for a project using Cloudinary
   */
  static async uploadProjectLogo(
    projectId: string,
    file: File,
    user: CrmUserProfile
  ): Promise<string> {
    try {
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) throw new Error('Organization ID not found')

      // Upload to Cloudinary using UploadService
      // Using a project-specific folder in Cloudinary
      const imageUrl = await UploadService.uploadFile(file, `projects/${organizationId}/logos`)

      // Update project with Cloudinary URL
      await this.updateProject(projectId, { logo_url: imageUrl }, user)

      return imageUrl
    } catch (error) {
      console.error('Error in uploadProjectLogo (Cloudinary):', error)
      throw error
    }
  }

  /**
   * Delete a project and its related data
   */
  static async deleteProject(projectId: string, user: CrmUserProfile): Promise<void> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      if (user.role !== 'organization' && !isAdministrator) {
        throw new Error('Only organizations and administrators can delete projects')
      }

      let projectCheckQuery = supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: existingProject } = await projectCheckQuery.single()

      if (!existingProject) {
        throw new Error('Project not found or access denied')
      }

      // Get all plot IDs for this project
      const { data: projectPlots, error: plotsFetchError } = await supabase
        .from('plots')
        .select('id')
        .eq('project_id', projectId)

      if (plotsFetchError) {
        console.error('Error fetching project plots:', plotsFetchError)
        throw new Error(`Failed to fetch project plots: ${plotsFetchError.message}`)
      }

      if (projectPlots && projectPlots.length > 0) {
        // Filter out any null/undefined values and ensure we have valid UUIDs
        const plotIds = projectPlots
          .map(p => p?.id)
          .filter((id): id is string => Boolean(id && typeof id === 'string'))

        if (plotIds.length === 0) {
          console.warn('No valid plot IDs found for deletion')
        } else {
          // First, delete quotation_items that reference these plots
          // Check if there are any quotation items first to avoid unnecessary queries
          const { data: existingQuotationItems } = await supabase
            .from('quotation_items')
            .select('id')
            .in('plot_id', plotIds)
            .limit(1)

          if (existingQuotationItems && existingQuotationItems.length > 0) {
            const { error: quotationItemsError } = await supabase
              .from('quotation_items')
              .delete()
              .in('plot_id', plotIds)

            if (quotationItemsError) {
              console.error('Error deleting quotation items:', quotationItemsError)
              throw new Error(`Failed to delete quotation items: ${quotationItemsError.message}`)
            }
          }

          // Also delete sale_items that reference these plots
          // Check if there are any sale items first
          const { data: existingSaleItems } = await supabase
            .from('sale_items')
            .select('id')
            .in('plot_id', plotIds)
            .limit(1)

          if (existingSaleItems && existingSaleItems.length > 0) {
            const { error: saleItemsError } = await supabase
              .from('sale_items')
              .delete()
              .in('plot_id', plotIds)

            if (saleItemsError) {
              console.error('Error deleting sale items:', saleItemsError)
              throw new Error(`Failed to delete sale items: ${saleItemsError.message}`)
            }
          }
        }
      }

      // Now delete plots linked to project
      const { error: plotsError } = await supabase
        .from('plots')
        .delete()
        .eq('project_id', projectId)

      if (plotsError && plotsError.code !== '42P01') {
        console.error('Error deleting plots:', plotsError)
        throw new Error(`Failed to delete project plots: ${plotsError.message}`)
      }

      // Delete blocks (if table exists)
      const { error: blocksError } = await supabase
        .from('blocks')
        .delete()
        .eq('project_id', projectId)

      if (blocksError && blocksError.code !== '42P01') {
        console.error('Error deleting blocks:', blocksError)
        throw new Error(`Failed to delete project blocks: ${blocksError.message}`)
      }

      const deleteProjectQuery = supabase
        .from('projects')
        .delete()
        .eq('id', projectId)

      if (!isAdministrator) {
        deleteProjectQuery.eq('organization_id', organizationId)
      }

      const { error: projectError } = await deleteProjectQuery

      if (projectError) {
        console.error('Error deleting project:', projectError)
        throw new Error(`Failed to delete project: ${projectError.message}`)
      }
    } catch (error) {
      console.error('Error in deleteProject:', error)
      throw error
    }
  }

  /**
   * Get all blocks for a project
   */
  static async getBlocks(projectId: string, user: CrmUserProfile): Promise<Block[]> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Project not found or access denied')
      }

      const { data: blocksData, error } = await supabase
        .from('blocks')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true })

      if (error) {
        console.error('Error fetching blocks:', error)
        throw new Error(`Failed to fetch blocks: ${error.message}`)
      }

      return (blocksData as Block[]) || []
    } catch (error) {
      console.error('Error in getBlocks:', error)
      throw error
    }
  }

  /**
   * Create a new block for a project
   */
  static async createBlock(
    projectId: string,
    data: CreateBlockData,
    user: CrmUserProfile
  ): Promise<Block> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Only organizations and administrators can create blocks
      if (user.role !== 'organization' && !isAdministrator) {
        throw new Error('Only organizations and administrators can create blocks')
      }

      // Verify project exists and get total plots
      let projectCheckQuery = supabase
        .from('projects')
        .select('id, number_of_plots')
        .eq('id', projectId)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Project not found or access denied')
      }

      // Validate block data
      if (!data.name || data.name.trim() === '') {
        throw new Error('Block name is required')
      }

      if (!data.number_of_plots || data.number_of_plots < 1) {
        throw new Error('Number of plots must be at least 1')
      }

      if (!data.grid_rows || data.grid_rows < 1) {
        throw new Error('Grid rows must be at least 1')
      }

      if (!data.grid_cols || data.grid_cols < 1) {
        throw new Error('Grid columns must be at least 1')
      }

      // Validate grid size can accommodate the number of plots
      if (data.grid_rows * data.grid_cols < data.number_of_plots) {
        throw new Error(`Grid size (${data.grid_rows}×${data.grid_cols} = ${data.grid_rows * data.grid_cols}) must be at least equal to number of plots (${data.number_of_plots})`)
      }

      // Check if block name already exists in this project
      const { data: existingBlock } = await supabase
        .from('blocks')
        .select('id')
        .eq('project_id', projectId)
        .eq('name', data.name.trim())
        .maybeSingle()

      if (existingBlock) {
        throw new Error(`Block name "${data.name}" already exists in this project`)
      }

      // Get existing blocks to validate total plots sum
      const { data: existingBlocks } = await supabase
        .from('blocks')
        .select('number_of_plots')
        .eq('project_id', projectId)

      const existingPlotsSum = (existingBlocks || []).reduce((sum, block) => sum + block.number_of_plots, 0)
      const newTotalPlots = existingPlotsSum + data.number_of_plots

      if (newTotalPlots > project.number_of_plots) {
        throw new Error(
          `Total plots in all blocks (${newTotalPlots}) cannot exceed project total plots (${project.number_of_plots}). ` +
          `Current blocks sum: ${existingPlotsSum}, adding: ${data.number_of_plots}`
        )
      }

      const { data: blockData, error } = await supabase
        .from('blocks')
        .insert({
          project_id: projectId,
          name: data.name.trim(),
          number_of_plots: data.number_of_plots,
          grid_rows: data.grid_rows,
          grid_cols: data.grid_cols,
          plot_number_series_start: data.plot_number_series_start?.trim() || null,
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating block:', error)
        throw new Error(`Failed to create block: ${error.message}`)
      }

      if (!blockData) {
        throw new Error('Failed to create block')
      }

      return blockData as Block
    } catch (error) {
      console.error('Error in createBlock:', error)
      throw error
    }
  }

  /**
   * Update block details
   */
  static async updateBlock(
    blockId: string,
    data: UpdateBlockData,
    user: CrmUserProfile
  ): Promise<Block> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Only organizations and administrators can update blocks
      if (user.role !== 'organization' && !isAdministrator) {
        throw new Error('Only organizations and administrators can update blocks')
      }

      // Verify block exists and get project_id
      const { data: block } = await supabase
        .from('blocks')
        .select('project_id, number_of_plots')
        .eq('id', blockId)
        .single()

      if (!block) {
        throw new Error('Block not found')
      }

      // Verify project exists and get total plots
      let projectCheckQuery = supabase
        .from('projects')
        .select('id, number_of_plots')
        .eq('id', block.project_id)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Access denied')
      }

      // Validate grid size if being updated
      if (data.grid_rows !== undefined && data.grid_cols !== undefined) {
        const number_of_plots = data.number_of_plots !== undefined ? data.number_of_plots : block.number_of_plots
        if (data.grid_rows * data.grid_cols < number_of_plots) {
          throw new Error(`Grid size (${data.grid_rows}×${data.grid_cols} = ${data.grid_rows * data.grid_cols}) must be at least equal to number of plots (${number_of_plots})`)
        }
      } else if (data.grid_rows !== undefined || data.grid_cols !== undefined) {
        // If only one dimension is being updated, we need current values
        const { data: currentBlock } = await supabase
          .from('blocks')
          .select('grid_rows, grid_cols, number_of_plots')
          .eq('id', blockId)
          .single()

        if (currentBlock) {
          const newRows = data.grid_rows !== undefined ? data.grid_rows : currentBlock.grid_rows
          const newCols = data.grid_cols !== undefined ? data.grid_cols : currentBlock.grid_cols
          const number_of_plots = data.number_of_plots !== undefined ? data.number_of_plots : currentBlock.number_of_plots

          if (newRows * newCols < number_of_plots) {
            throw new Error(`Grid size (${newRows}×${newCols} = ${newRows * newCols}) must be at least equal to number of plots (${number_of_plots})`)
          }
        }
      }

      // If updating block name, check for uniqueness
      if (data.name) {
        const { data: existingBlock } = await supabase
          .from('blocks')
          .select('id')
          .eq('project_id', block.project_id)
          .eq('name', data.name.trim())
          .neq('id', blockId)
          .maybeSingle()

        if (existingBlock) {
          throw new Error(`Block name "${data.name}" already exists in this project`)
        }
      }

      // If updating number_of_plots, validate total sum
      if (data.number_of_plots !== undefined) {
        if (data.number_of_plots < 1) {
          throw new Error('Number of plots must be at least 1')
        }

        // (Restriction removed) Allow decreasing number of units for existing blocks
        // if (data.number_of_plots < block.number_of_plots) { ... }

        // Get all blocks for this project
        const { data: allBlocks } = await supabase
          .from('blocks')
          .select('id, number_of_plots')
          .eq('project_id', block.project_id)

        if (allBlocks) {
          const otherBlocksSum = allBlocks
            .filter(b => b.id !== blockId)
            .reduce((sum, b) => sum + b.number_of_plots, 0)
          const newTotalPlots = otherBlocksSum + data.number_of_plots

          if (newTotalPlots > project.number_of_plots) {
            throw new Error(
              `Total plots in all blocks (${newTotalPlots}) cannot exceed project total plots (${project.number_of_plots}). ` +
              `Other blocks sum: ${otherBlocksSum}, updating to: ${data.number_of_plots}`
            )
          }
        }
      }

      const updateData: Record<string, unknown> = {
        updated_at: new Date().toISOString()
      }

      if (data.name !== undefined) {
        updateData.name = data.name.trim()
      }
      if (data.number_of_plots !== undefined) {
        updateData.number_of_plots = data.number_of_plots
      }
      if (data.grid_rows !== undefined) {
        updateData.grid_rows = data.grid_rows
      }
      if (data.grid_cols !== undefined) {
        updateData.grid_cols = data.grid_cols
      }
      if (data.plot_number_series_start !== undefined) {
        updateData.plot_number_series_start = data.plot_number_series_start.trim() || null
      }

      const { data: blockData, error } = await supabase
        .from('blocks')
        .update(updateData)
        .eq('id', blockId)
        .select()
        .single()

      if (error) {
        console.error('Error updating block:', error)
        throw new Error(`Failed to update block: ${error.message}`)
      }

      if (!blockData) {
        throw new Error('Failed to update block')
      }

      return blockData as Block
    } catch (error) {
      console.error('Error in updateBlock:', error)
      throw error
    }
  }

  /**
   * Delete a block
   */
  static async deleteBlock(blockId: string, user: CrmUserProfile): Promise<void> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Only organizations and administrators can delete blocks
      if (user.role !== 'organization' && !isAdministrator) {
        throw new Error('Only organizations and administrators can delete blocks')
      }

      // Verify block exists and get project_id
      const { data: block } = await supabase
        .from('blocks')
        .select('project_id')
        .eq('id', blockId)
        .single()

      if (!block) {
        throw new Error('Block not found')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id')
        .eq('id', block.project_id)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Access denied')
      }

      // Check if block has any plots (including temporary ones)
      const { count } = await supabase
        .from('plots')
        .select('*', { count: 'exact', head: true })
        .eq('block_id', blockId)

      if (count && count > 0) {
        throw new Error('Cannot delete block. It likely contains units. Remove all units from the block first.')
      }

      const { error } = await supabase
        .from('blocks')
        .delete()
        .eq('id', blockId)

      if (error) {
        console.error('Error deleting block:', error)
        throw new Error(`Failed to delete block: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in deleteBlock:', error)
      throw error
    }
  }

  /**
   * Create a new plot at specific grid position
   */
  static async createPlot(
    projectId: string,
    data: CreatePlotData,
    user: CrmUserProfile
  ): Promise<Plot> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id, number_of_plots')
        .eq('id', projectId)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Project not found or access denied')
      }

      // If block_id is provided, validate it belongs to the project and check grid bounds
      if (data.block_id) {
        // First check if project has any blocks
        const { count: blockCount } = await supabase
          .from('blocks')
          .select('*', { count: 'exact', head: true })
          .eq('project_id', projectId)

        if (blockCount === 0) {
          throw new Error('This project has no blocks. Units cannot be assigned to blocks.')
        }

        const { data: block } = await supabase
          .from('blocks')
          .select('id, grid_rows, grid_cols, number_of_plots')
          .eq('id', data.block_id)
          .eq('project_id', projectId)
          .single()

        if (!block) {
          throw new Error('Block not found or does not belong to this project')
        }

        // Validate grid position is within block bounds
        if (data.grid_row >= block.grid_rows || data.grid_col >= block.grid_cols) {
          throw new Error(`Grid position (${data.grid_row}, ${data.grid_col}) is out of block bounds (${block.grid_rows}×${block.grid_cols})`)
        }

        // Validate that the grid position maps to a valid cell index (within number_of_plots)
        // Cell index = row * gridCols + col, must be < number_of_plots
        const cellIndex = data.grid_row * block.grid_cols + data.grid_col
        if (cellIndex >= block.number_of_plots) {
          throw new Error(`Grid position (${data.grid_row}, ${data.grid_col}) is beyond the allowed ${block.number_of_plots} plots for this block`)
        }
      } else {
        // For plots without blocks, validate against calculated grid bounds
        const gridDimensions = this.calculateGridDimensions(project.number_of_plots)
        if (data.grid_row >= gridDimensions.rows || data.grid_col >= gridDimensions.cols) {
          throw new Error(`Grid position (${data.grid_row}, ${data.grid_col}) is out of bounds (${gridDimensions.rows}×${gridDimensions.cols})`)
        }

        // Validate that the grid position maps to a valid cell index (within number_of_plots)
        // Cell index = row * gridCols + col, must be < number_of_plots
        const cellIndex = data.grid_row * gridDimensions.cols + data.grid_col
        if (cellIndex >= project.number_of_plots) {
          throw new Error(`Grid position (${data.grid_row}, ${data.grid_col}) is beyond the allowed ${project.number_of_plots} plots`)
        }

        // Skip pre-checks for duplicate grid position when block_id is null
      }

      // Skip pre-checks for duplicate plot number as requested

      const sanitizedLocation = data.unit_location?.trim() || null
      const sanitizedDescription = data.unit_description?.trim() || null

      const { data: plotData, error } = await supabase
        .from('plots')
        .insert({
          project_id: projectId,
          block_id: data.block_id || null,
          plot_number: data.plot_number,
          grid_row: data.grid_row,
          grid_col: data.grid_col,
          status: data.status,
          unit_location: sanitizedLocation,
          unit_description: sanitizedDescription,
          sold_to: data.sold_to || null,
          sold_by: data.sold_by || null,
          hold_by: data.hold_by || null,
          hold_valid_till: data.hold_valid_till || null,
          plot_size: data.plot_size || null,
          width: data.width || null,
          length: data.length || null,
          dimension_unit: data.dimension_unit || null,
          price: data.price || null,
          registry_date: data.registry_date || null,
          sold_date: data.sold_date || (['sold', 'registry'].includes(data.status) ? new Date().toISOString().split('T')[0] : null),
          registry_name: data.registry_name || null,
          expected_registry_date: data.expected_registry_date || null,
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating plot:', error)
        throw new Error(`Failed to create plot: ${error.message}`)
      }

      if (!plotData) {
        throw new Error('Failed to create plot')
      }

      // Create timeline event for unit creation
      try {
        await unitTimelineService.createUnitTimelineEvent({
          plot_id: plotData.id,
          event_type: 'unit_created',
          title: `Unit ${data.plot_number} Created`,
          description: `Unit ${data.plot_number} was created with status: ${data.status}`,
          metadata: {
            plot_number: data.plot_number,
            status: data.status,
            hold_by: data.hold_by || null,
            price: data.price || null,
            plot_size: data.plot_size || null
          }
        })
      } catch (timelineError) {
        // Log but don't fail the plot creation if timeline event fails
        console.error('Failed to create timeline event for unit creation:', timelineError)
      }

      // Emit socket event for live updates
      metaSocket.getSocket()?.emit('inventory-updated', {
        projectId,
        action: 'create_plot',
        senderId: user.id
      })

      return plotData as Plot
    } catch (error) {
      console.error('Error in createPlot:', error)
      throw error
    }
  }

  /**
   * Bulk create plots
   */
  static async bulkCreatePlots(
    projectId: string,
    plots: CreatePlotData[],
    user: CrmUserProfile
  ): Promise<Plot[]> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : (plots[0] as CreatePlotData & { organization_id: string }).organization_id

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id, organization_id')
        .eq('id', projectId)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()
      if (!project) {
        throw new Error('Project not found or access denied')
      }

      const plotsToInsert = plots.map(data => ({
        project_id: projectId,
        block_id: data.block_id || null,
        plot_number: data.plot_number,
        grid_row: data.grid_row,
        grid_col: data.grid_col,
        status: data.status,
        unit_location: data.unit_location?.trim() || null,
        unit_description: data.unit_description?.trim() || null,
        sold_to: data.sold_to || null,
        sold_by: data.sold_by || null,
        hold_by: data.hold_by || null,
        hold_valid_till: data.hold_valid_till || null,
        plot_size: data.plot_size || null,
        width: data.width || null,
        length: data.length || null,
        dimension_unit: data.dimension_unit || null,
        price: data.price || null,
        registry_date: data.registry_date || null,
        updated_at: new Date().toISOString()
      }))

      // Batch insert into Supabase
      const { data, error } = await supabase
        .from('plots')
        .insert(plotsToInsert)
        .select()

      const insertedData = data as Plot[] | null

      if (error) {
        console.error('Error bulk creating plots:', error)
        throw new Error(`Failed to bulk create plots: ${error.message}`)
      }

      // Try to create timeline events for each (non-blocking)
      if (insertedData) {
        Promise.all(insertedData.map(async (plot: Plot) => {
          try {
            await unitTimelineService.createUnitTimelineEvent({
              plot_id: plot.id,
              event_type: 'unit_created',
              title: `Unit ${plot.plot_number} Created (Bulk)`,
              description: `Unit ${plot.plot_number} was created via bulk action with status: ${plot.status}`,
              metadata: {
                plot_number: plot.plot_number,
                status: plot.status,
                bulk: true
              }
            })
          } catch (err) {
            console.error('Failed to create timeline event for plot:', plot.id, err)
          }
        })).catch(err => console.error('Bulk timeline error:', err))
      }

      return (insertedData as Plot[]) || []
    } catch (error) {
      console.error('Error in bulkCreatePlots:', error)
      throw error
    }
  }


  /**
   * Release a unit from hold for a specific user.
   * Logic:
   * 1. Fetches current hold status.
   * 2. Removes the specified user from the hold list.
   * 3. If no other holders remain, sets status to 'available'.
   * 4. If other holders remain, keeps status as 'hold' and updates the list.
   */
  static async releaseUnitFromHold(plotId: string, profile: CrmUserProfile, requesterName?: string) {
    // Fetch current unit details to handle multi-hold release
    const { data: currentUnit } = await supabase
      .from('plots')
      .select('hold_by, status, hold_valid_till')
      .eq('id', plotId)
      .single()

    if (!currentUnit || (currentUnit.status !== 'hold' && currentUnit.status !== 'strong_hold')) {
      return
    }

    let newStatus: PlotStatus = 'available'
    let newHoldBy: string | null = null
    let newHoldValidTill: string | null = null
    let shouldRelease = true

    if (currentUnit.hold_by) {
      // Parse holds
      let holdEntries: HoldEntry[] = []

      try {
        const holdByStr = typeof currentUnit.hold_by === 'string' ? currentUnit.hold_by : JSON.stringify(currentUnit.hold_by)
        if (holdByStr.trim().startsWith('[')) {
          holdEntries = JSON.parse(holdByStr)
        } else if (typeof currentUnit.hold_by === 'string') {
          // Legacy comma separated
          const names = currentUnit.hold_by.split(',').map(s => s.trim()).filter(Boolean)
          holdEntries = names.map(name => ({ name, till: null }))
        } else if (Array.isArray(currentUnit.hold_by)) {
          const names = currentUnit.hold_by as string[]
          holdEntries = names.map(name => ({ name, till: null }))
        }
      } catch (_e) {
        // If parsing fails, treat as simple string/array
        const str = String(currentUnit.hold_by)
        const names = str.split(',').map(s => s.trim()).filter(Boolean)
        holdEntries = names.map(name => ({ name, till: null }))
      }

      // Filter out the requester
      if (requesterName) {
        holdEntries = holdEntries.filter(
          h => h.name.toLowerCase() !== requesterName.trim().toLowerCase()
        )

        // If we removed someone, and there are still people left, keep it on hold
        if (holdEntries.length > 0) {
          shouldRelease = false
          newStatus = currentUnit.status as PlotStatus // Keep existing status (hold/strong_hold)
          newHoldBy = JSON.stringify(holdEntries)

          // Recalculate global hold_valid_till
          const latestExpiry = holdEntries.reduce((max, h) => {
            if (!h.till) return max
            if (!max) return h.till
            return new Date(h.till) > new Date(max) ? h.till : max
          }, null as string | null)
          newHoldValidTill = latestExpiry
        }
      } else {
        // Fallback: if no requester name provided, full release
        shouldRelease = true
      }
    }

    await this.updatePlot(
      plotId,
      {
        status: shouldRelease ? ('available' as PlotStatus) : newStatus,
        hold_by: shouldRelease ? null : newHoldBy,
        hold_valid_till: shouldRelease ? null : newHoldValidTill
      },
      profile
    )
  }

  /**
   * Update plot details
   */
  static async updatePlot(
    plotId: string,
    data: UpdatePlotData,
    user: CrmUserProfile
  ): Promise<Plot> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify plot exists and get current values for comparison
      const { data: plot } = await supabase
        .from('plots')
        .select('*')
        .eq('id', plotId)
        .single()

      if (!plot) {
        throw new Error('Plot not found')
      }

      const previousStatus = plot.status
      const previousHoldBy = plot.hold_by
      const previousPrice = plot.price

      // CONFLICT VALIDATION: Prevent conflicting strong hold changes
      if (data.status === 'strong_hold' && previousStatus === 'strong_hold') {
        throw new Error('This unit has already been placed on Strong Hold by another user. Action aborted to ensure data consistency.')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id, organization_id')
        .eq('id', plot.project_id)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Access denied')
      }

      // If updating plot_number, check for uniqueness within the same block (or null block)
      if (data.plot_number) {
        let existingPlotNumberQuery = supabase
          .from('plots')
          .select('id')
          .eq('project_id', plot.project_id)
          .ilike('plot_number', data.plot_number.replace(/[%_]/g, '\\$&'))
          .neq('id', plotId)

        if (plot.block_id) {
          existingPlotNumberQuery = existingPlotNumberQuery.eq('block_id', plot.block_id)
        } else {
          existingPlotNumberQuery = existingPlotNumberQuery.is('block_id', null)
        }

        const { data: existingPlotNumber, error: existingNumberError } = await existingPlotNumberQuery
          .maybeSingle()

        if (existingNumberError && existingNumberError.code !== 'PGRST116') {
          throw existingNumberError
        }

        if (existingPlotNumber) {
          throw new Error(`Plot number "${data.plot_number}" already exists in this block`)
        }
      }

      // Check for pending release requests if status is being changed
      if (data.status && data.status !== previousStatus) {
        const pendingRequests = await unitReleaseRequestService.checkPendingReleaseRequests([plotId])
        if (pendingRequests.has(plotId)) {
          const request = pendingRequests.get(plotId)!
          throw new Error(
            `Cannot change status: Unit ${request.plot_number} has a pending release request. Reason: ${request.reason}`
          )
        }
      }

      // Destructure exclude_lead_id and ensure it's not sent to Supabase
      const { exclude_lead_id, ...supabasePayload } = { ...data } as UpdatePlotData & { exclude_lead_id?: string }
      const updatePayload = { 
        ...supabasePayload,
        updated_at: new Date().toISOString()
      }

      if (updatePayload.unit_location !== undefined) {
        updatePayload.unit_location = updatePayload.unit_location.trim()
      }

      // Enforce clearing holds when unit is sold, registered, available, or resell
      if (['sold', 'registry', 'available', 'resell'].includes(updatePayload.status as string)) {
        updatePayload.hold_by = null
        updatePayload.hold_valid_till = null
      }

      // Clear registry date if status is not registry
      if (updatePayload.status && updatePayload.status !== 'registry' && updatePayload.registry_date === undefined) {
        updatePayload.registry_date = null
      }

      // Clear expected registry date if status is not sold
      if (updatePayload.status && updatePayload.status !== 'sold' && updatePayload.expected_registry_date === undefined) {
        updatePayload.expected_registry_date = null
      }

      // Clear sold date and registry name if status is available or resell
      if (updatePayload.status && (updatePayload.status === 'available' || updatePayload.status === 'resell') && updatePayload.sold_date === undefined) {
        updatePayload.sold_date = null
        updatePayload.registry_name = null
      }

      // Auto-set sold_date if status is changed to sold or registry and sold_date is not provided
      if (updatePayload.status && (updatePayload.status === 'sold' || updatePayload.status === 'registry') &&
        previousStatus !== 'sold' && previousStatus !== 'registry' &&
        updatePayload.sold_date === undefined) {
        updatePayload.sold_date = new Date().toISOString().split('T')[0]
      }

      if (updatePayload.status === 'strong_hold') {
        // For strong hold, ensure only the verified winner remains in hold_by
        try {
          const currentHoldBy = updatePayload.hold_by || plot.hold_by
          const holdByStr = typeof currentHoldBy === 'string' ? currentHoldBy : JSON.stringify(currentHoldBy)

          if (holdByStr && holdByStr.trim().startsWith('[')) {
            const holdEntries = JSON.parse(holdByStr) as HoldEntry[]
            const verifiedEntry = holdEntries.find(h => h.otp_verified === true)
            if (verifiedEntry) {
              updatePayload.hold_by = JSON.stringify([verifiedEntry])
              if (verifiedEntry.till) {
                updatePayload.hold_valid_till = verifiedEntry.till
              }
            }
          }
        } catch {
          console.error('Error filtering hold_by for strong hold update')
        }
      }

      // ATOMIC TRANSACTION ANALOGY: Synchronous update of plot and related leads
      const { data: plotData, error } = await supabase
        .from('plots')
        .update(updatePayload)
        .eq('id', plotId)
        .select()
        .single()

      if (error) {
        console.error('Error updating plot:', error)
        throw new Error(`Failed to update plot: ${error.message}`)
      }

      if (!plotData) {
        throw new Error('Failed to update plot')
      }

      // If unit is sold, registered, or put on strong hold, update other holders' leads to 'Side Visit'
      const isSoldOrRegistryStatus = (data.status === 'sold' || data.status === 'registry') && previousStatus !== 'sold' && previousStatus !== 'registry'
      const isStrongHoldStatus = data.status === 'strong_hold' && previousStatus !== 'strong_hold'
      const isTransitionToExclusive = isSoldOrRegistryStatus || isStrongHoldStatus

      if (isTransitionToExclusive && previousHoldBy) {
        // Parse holdBy to get lead IDs
        let holdEntries: HoldEntry[] = []
        try {
          const holdByStr = typeof previousHoldBy === 'string' ? previousHoldBy : JSON.stringify(previousHoldBy)
          if (holdByStr.trim().startsWith('[')) {
            holdEntries = JSON.parse(holdByStr)
          }
        } catch {
          console.error('Error parsing hold_by for lead stage update')
        }

        // Identify the winner (for Strong Hold, it's the one who just got it; for Sold, everyone is a loser)
        let winningLeadId: string | null = null
        if (isStrongHoldStatus && data.hold_by) {
          try {
            const newHoldByStr = typeof data.hold_by === 'string' ? data.hold_by : JSON.stringify(data.hold_by)
            if (newHoldByStr.trim().startsWith('[')) {
              const newHoldEntries = JSON.parse(newHoldByStr) as HoldEntry[]
              const verified = newHoldEntries.find(h => h.otp_verified === true)
              if (verified) winningLeadId = verified.lead_id || null
            }
          } catch {
            console.error('Error parsing new hold_by for winner identification')
          }
        }

        // If we still don't have a winner from the payload, check the database (plotData)
        if (isStrongHoldStatus && !winningLeadId && plotData.hold_by) {
          try {
            const plotHoldByStr = typeof plotData.hold_by === 'string' ? plotData.hold_by : JSON.stringify(plotData.hold_by)
            if (plotHoldByStr.trim().startsWith('[')) {
              const plotHoldEntries = JSON.parse(plotHoldByStr) as HoldEntry[]
              const verified = plotHoldEntries.find(h => h.otp_verified === true)
              if (verified) winningLeadId = verified.lead_id || null
            }
          } catch (_e) {
            // ignore
          }
        }

        const losers = holdEntries
          .filter(h => {
            const leadId = typeof h === 'object' ? (h.lead_id || h.leadId) : null
            return leadId && leadId !== exclude_lead_id && leadId !== winningLeadId
          })

        const leadIds = losers
          .map(h => typeof h === 'object' ? (h.lead_id || h.leadId) : null)
          .filter(Boolean) as string[]

        if (leadIds.length > 0) {
          // Update leads to 'Side Visit' stage and clear unit associations
          const { error: leadsError } = await supabase
            .from('leads')
            .update({
              deal_stage: 'Side Visit',
              plot_id: null,
              primary_plot_id: null,
              plot_ids: [], // Clear all plot associations for better visibility management
              updated_at: new Date().toISOString()
            })
            .in('id', leadIds)
            .neq('deal_stage', 'Closed Won')
            .neq('deal_stage', 'Closed Lost')

          if (leadsError) {
            console.error('Error updating loser leads to Side Visit:', leadsError)
          } else {
            // Create timeline events and send notifications for losers
            for (const loser of losers) {
              const leadId = loser.lead_id || loser.leadId
              if (!leadId) continue

              const agentId = loser.agent_id || loser.agentId

              if (!leadId) continue // Skip if for some reason leadId is missing

              try {
                // Determine reason for loss
                const lossReason = isStrongHoldStatus ? 'another customer put unit on Strong Hold' : `unit was ${UI_TERMINOLOGY.SOLD.toLowerCase()} to another customer`
                const lossTitle = isStrongHoldStatus ? 'Unit Put on Strong Hold by Another' : `Unit ${UI_TERMINOLOGY.SOLD} to Someone Else`

                // LOGGER: Audit logs for status changes
                await timelineService.createTimelineEvent({
                  lead_id: leadId,
                  event_type: 'status_change',
                  event_subtype: 'status_updated',
                  title: lossTitle,
                  description: `Deal stage changed to Side Visit because unit ${plotData.plot_number} ${lossReason}.`,
                  metadata: {
                    old_stage: 'Unknown',
                    new_stage: 'Side Visit',
                    reason: isStrongHoldStatus ? 'unit_strong_hold_to_other' : 'unit_sold_to_other',
                    plot_id: plotId,
                    plot_number: plotData.plot_number,
                    audit_log: true
                  },
                  priority: 'high',
                  is_private: false
                })

                // Send notification to the agent who lost the unit
                let targetAgentId = agentId
                if (!targetAgentId) {
                  const { data: leadData } = await supabase.from('leads').select('assigned_to').eq('id', leadId).single()
                  targetAgentId = leadData?.assigned_to
                }

                if (targetAgentId) {
                  await NotificationService.createNotification({
                    user_id: targetAgentId,
                    title: `Unit ${plotData.plot_number} ${isStrongHoldStatus ? 'on Strong Hold' : UI_TERMINOLOGY.SOLD}`,
                    body: `You have lost the hold on unit ${plotData.plot_number} for your lead as it was ${isStrongHoldStatus ? 'placed on Strong Hold' : UI_TERMINOLOGY.SOLD.toLowerCase()} to another customer. Deal stage updated to Side Visit.`,
                    type: 'system',
                    priority: 'high',
                    lead_id: leadId,
                    organization_id: project.organization_id || user.organization_id
                  })
                }
              } catch {
                console.error(`Error processing loss for lead ${leadId}`)
              }
            }
          }
        }

        // Notification for the Winner (Strong Hold only)
        if (isStrongHoldStatus && winningLeadId) {
          try {
            const { data: winnerLead } = await supabase.from('leads').select('assigned_to').eq('id', winningLeadId).single()
            if (winnerLead?.assigned_to) {
              await NotificationService.createNotification({
                user_id: winnerLead.assigned_to,
                title: `Strong Hold Successful: Unit ${plotData.plot_number}`,
                body: `Congratulations! Unit ${plotData.plot_number} has been successfully placed on Strong Hold for your customer.`,
                type: 'system',
                priority: 'normal',
                lead_id: winningLeadId,
                organization_id: project.organization_id || user.organization_id
              })
            }
          } catch {
            console.error('Error sending success notification to winner')
          }
        }
      }

      // Create timeline events for significant changes
      try {
        const changes: TimelineChange[] = []

        // Track status change
        const hasStatusChange = data.status && data.status !== previousStatus
        if (hasStatusChange) {
          changes.push({
            type: 'status',
            data: {
              previous_status: previousStatus,
              new_status: data.status,
              previous_sold_to: plot.sold_to || null,
              previous_sold_by: plot.sold_by || null,
              audit_log: true
            }
          })
        }

        // Track hold release (status change from hold to available)
        const isHoldRelease = hasStatusChange && (previousStatus === 'hold' || previousStatus === 'strong_hold') && data.status === 'available'
        if (isHoldRelease) {
          changes.push({
            type: 'hold_released',
            data: {
              previous_status: previousStatus,
              previous_hold_by: previousHoldBy || null,
              audit_log: true
            }
          })
        }

        // Track hold assignment (status change to hold/strong_hold)
        const isHoldAssignment = hasStatusChange && (data.status === 'hold' || data.status === 'strong_hold')
        if (isHoldAssignment) {
          const holdBy = data.hold_by || plotData.hold_by || 'Unknown'
          changes.push({
            type: 'hold_assigned',
            data: {
              hold_by: holdBy,
              hold_valid_till: data.hold_valid_till || plotData.hold_valid_till || null,
              previous_hold_by: previousHoldBy || null,
              previous_status: previousStatus,
              audit_log: true
            }
          })
        }

        // Track hold reassignment (without status change)
        const hasHoldReassignment = data.hold_by !== undefined && data.hold_by !== previousHoldBy && !hasStatusChange
        if (hasHoldReassignment) {
          const currentStatus = plotData.status
          if (data.hold_by && data.hold_by !== previousHoldBy && (currentStatus === 'hold' || currentStatus === 'strong_hold')) {
            changes.push({
              type: 'hold_reassigned',
              data: {
                hold_by: data.hold_by,
                previous_hold_by: previousHoldBy || null,
                hold_valid_till: data.hold_valid_till || plotData.hold_valid_till || null,
                audit_log: true
              }
            })
          }
        }

        // Track price change
        const hasPriceChange = data.price !== undefined && data.price !== previousPrice
        if (hasPriceChange) {
          const priceChange = previousPrice ? Number(data.price) - Number(previousPrice) : null
          changes.push({
            type: 'price',
            data: {
              previous_price: previousPrice || null,
              new_price: data.price || null,
              price_change: priceChange
            }
          })
        }

        // Track sold status
        const isSold = hasStatusChange && data.status === 'sold'
        if (isSold) {
          changes.push({
            type: 'sold',
            data: {
              sold_to: data.sold_to || null,
              sold_by: data.sold_by || null,
              sold_date: data.sold_date || null,
              price: data.price || previousPrice || null,
              expected_registry_date: data.expected_registry_date || null
            }
          })
        }

        // Track registry status
        const isRegistry = hasStatusChange && data.status === 'registry'
        if (isRegistry) {
          changes.push({
            type: 'registry',
            data: {
              sold_to: data.sold_to || null,
              sold_by: data.sold_by || null,
              sold_date: data.sold_date || null,
              registry_name: data.registry_name || null,
              registry_date: data.registry_date || null
            }
          })
        }

        // Track other details
        const hasOtherChanges =
          data.plot_number ||
          data.plot_size ||
          data.width ||
          data.length ||
          data.sold_to ||
          data.sold_by ||
          data.unit_location
        if (hasOtherChanges && !hasStatusChange && !hasHoldReassignment && !hasPriceChange) {
          changes.push({
            type: 'other',
            data: {
              updated_fields: Object.keys(data).filter(key => data[key as keyof UpdatePlotData] !== undefined)
            }
          })
        }

        // Create timeline event(s)
        const timelineEvents: Array<Promise<string>> = []

        // If multiple changes, create a single combined event
        if (changes.length > 1) {
          const changeDescriptions: string[] = []
          const combinedMetadata: TimelineChangeData = {}

          changes.forEach(change => {
            if (change.type === 'status') {
              const prev = this.formatStatusForTimeline(change.data.previous_status)
              const next = this.formatStatusForTimeline(change.data.new_status)
              changeDescriptions.push(`Status changed from ${prev} to ${next}`)
              combinedMetadata.previous_status = change.data.previous_status
              combinedMetadata.new_status = change.data.new_status
              combinedMetadata.previous_sold_to = change.data.previous_sold_to
              combinedMetadata.previous_sold_by = change.data.previous_sold_by
            } else if (change.type === 'hold_released') {
              changeDescriptions.push('Hold was released')
              combinedMetadata.previous_status = change.data.previous_status
              combinedMetadata.previous_hold_by = change.data.previous_hold_by
            } else if (change.type === 'hold_assigned') {
              const holderNames = this.formatHoldByForTimeline(change.data.hold_by)
              const statusName = this.formatStatusForTimeline(data.status)
              changeDescriptions.push(`Unit put on ${statusName.toLowerCase()} by ${holderNames}`)
              combinedMetadata.hold_by = change.data.hold_by
              combinedMetadata.hold_valid_till = change.data.hold_valid_till
              combinedMetadata.previous_hold_by = change.data.previous_hold_by
            } else if (change.type === 'hold_reassigned') {
              const prevHolders = this.formatHoldByForTimeline(change.data.previous_hold_by)
              const currentHolders = this.formatHoldByForTimeline(change.data.hold_by)
              changeDescriptions.push(`Hold reassigned from ${prevHolders || 'unassigned'} to ${currentHolders}`)
              combinedMetadata.hold_by = change.data.hold_by
              combinedMetadata.previous_hold_by = change.data.previous_hold_by
              combinedMetadata.hold_valid_till = change.data.hold_valid_till
            } else if (change.type === 'price') {
              const prevPrice = change.data.previous_price ? Number(change.data.previous_price).toLocaleString('en-IN') : 'N/A'
              const newPrice = change.data.new_price ? Number(change.data.new_price).toLocaleString('en-IN') : 'N/A'
              changeDescriptions.push(`Price updated from ₹${prevPrice} to ₹${newPrice}`)
              combinedMetadata.previous_price = change.data.previous_price
              combinedMetadata.new_price = change.data.new_price
              combinedMetadata.price_change = change.data.price_change
            } else if (change.type === 'sold') {
              changeDescriptions.push(`Unit ${UI_TERMINOLOGY.SOLD.toLowerCase()}${change.data.sold_to ? ` to ${change.data.sold_to}` : ''}${change.data.sold_by ? ` by ${change.data.sold_by}` : ''}`)
              combinedMetadata.sold_to = change.data.sold_to
              combinedMetadata.sold_by = change.data.sold_by
              combinedMetadata.price = change.data.price
              combinedMetadata.sold_date = change.data.sold_date
              combinedMetadata.expected_registry_date = change.data.expected_registry_date
            } else if (change.type === 'registry') {
              changeDescriptions.push(`Unit registered${change.data.sold_to ? ` to ${change.data.sold_to}` : ''}${change.data.sold_by ? ` by ${change.data.sold_by}` : ''}`)
              combinedMetadata.sold_to = change.data.sold_to
              combinedMetadata.sold_by = change.data.sold_by
              combinedMetadata.sold_date = change.data.sold_date
              combinedMetadata.registry_name = change.data.registry_name
              combinedMetadata.registry_date = change.data.registry_date
            }
          })

          timelineEvents.push(
            unitTimelineService.createUnitTimelineEvent({
              plot_id: plotId,
              event_type: 'details_updated',
              title: 'Unit Updated',
              description: changeDescriptions.join('; '),
              metadata: combinedMetadata
            })
          )
        } else if (changes.length === 1) {
          // Single change - create specific event type
          const change = changes[0]
          if (change.type === 'status') {
            timelineEvents.push(
              unitTimelineService.createUnitTimelineEvent({
                plot_id: plotId,
                event_type: 'status_change',
                title: `Status Changed: ${this.formatStatusForTimeline(change.data.previous_status)} → ${this.formatStatusForTimeline(change.data.new_status)}`,
                description: `Unit status changed from ${this.formatStatusForTimeline(change.data.previous_status)} to ${this.formatStatusForTimeline(change.data.new_status)}`,
                metadata: {
                  ...change.data,
                  previous_sold_to: change.data.previous_sold_to || null,
                  previous_sold_by: change.data.previous_sold_by || null
                }
              })
            )
          } else if (change.type === 'hold_released') {
            timelineEvents.push(
              unitTimelineService.createUnitTimelineEvent({
                plot_id: plotId,
                event_type: 'hold_released',
                title: 'Hold Released',
                description: 'Unit hold was released and is now available',
                metadata: change.data
              })
            )
          } else if (change.type === 'hold_assigned') {
            const holderNames = this.formatHoldByForTimeline(change.data.hold_by)
            timelineEvents.push(
              unitTimelineService.createUnitTimelineEvent({
                plot_id: plotId,
                event_type: 'hold_assigned',
                title: 'Unit Put on Hold',
                description: `Unit was put on ${this.formatStatusForTimeline(data.status).toLowerCase()} by ${holderNames}${change.data.hold_valid_till ? ` until ${new Date(String(change.data.hold_valid_till)).toLocaleDateString()}` : ''}`,
                metadata: change.data
              })
            )
          } else if (change.type === 'hold_reassigned') {
            const prevHolders = this.formatHoldByForTimeline(change.data.previous_hold_by)
            const currentHolders = this.formatHoldByForTimeline(change.data.hold_by)
            timelineEvents.push(
              unitTimelineService.createUnitTimelineEvent({
                plot_id: plotId,
                event_type: 'hold_assigned',
                title: 'Hold Reassigned',
                description: `Unit hold was reassigned from ${prevHolders || 'unassigned'} to ${currentHolders}`,
                metadata: change.data
              })
            )
          } else if (change.type === 'price') {
            const prevPrice = change.data.previous_price ? Number(change.data.previous_price).toLocaleString('en-IN') : 'N/A'
            const newPrice = change.data.new_price ? Number(change.data.new_price).toLocaleString('en-IN') : 'N/A'
            timelineEvents.push(
              unitTimelineService.createUnitTimelineEvent({
                plot_id: plotId,
                event_type: 'price_updated',
                title: 'Price Updated',
                description: `Unit price was ${change.data.previous_price ? `updated from ₹${prevPrice} to ₹${newPrice}` : `set to ₹${newPrice}`}`,
                metadata: change.data
              })
            )
          } else if (change.type === 'sold') {
            timelineEvents.push(
              unitTimelineService.createUnitTimelineEvent({
                plot_id: plotId,
                event_type: 'sold',
                title: `Unit ${UI_TERMINOLOGY.SOLD}`,
                description: `Unit was ${UI_TERMINOLOGY.SOLD.toLowerCase()}${change.data.sold_to ? ` to ${change.data.sold_to}` : ''}${change.data.sold_by ? ` by ${change.data.sold_by}` : ''}`,
                metadata: change.data
              })
            )
          } else if (change.type === 'registry') {
            timelineEvents.push(
              unitTimelineService.createUnitTimelineEvent({
                plot_id: plotId,
                event_type: 'status_change', // Reuse status_change or specific type if needed
                title: 'Unit Registered',
                description: `Unit was registered${change.data.sold_to ? ` to ${change.data.sold_to}` : ''}${change.data.sold_by ? ` by ${change.data.sold_by}` : ''}`,
                metadata: change.data
              })
            )
          } else if (change.type === 'other') {
            timelineEvents.push(
              unitTimelineService.createUnitTimelineEvent({
                plot_id: plotId,
                event_type: 'details_updated',
                title: 'Unit Details Updated',
                description: 'Unit details were updated',
                metadata: change.data
              })
            )
          }
        }

        // Create all timeline events in parallel (don't wait for them)
        void Promise.all(timelineEvents).catch((timelineError) => {
          // Log but don't fail the plot update if timeline events fail
          console.error('Failed to create timeline events for unit update:', timelineError)
        })
      } catch (timelineError) {
        // Log but don't fail the plot update if timeline event fails
        console.error('Failed to create timeline events for unit update:', timelineError)
      }

      // Emit socket event for live updates
      metaSocket.getSocket()?.emit('inventory-updated', {
        projectId: plot.project_id,
        plotId,
        action: 'update_plot',
        senderId: user.id
      })

      return plotData as Plot
    } catch (error) {
      console.error('Error in updatePlot:', error)
      throw error
    }
  }

  /**
   * Delete a plot
   */
  static async deletePlot(plotId: string, user: CrmUserProfile): Promise<void> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      const { data: plot } = await supabase
        .from('plots')
        .select('project_id, block_id, status')
        .eq('id', plotId)
        .single()

      if (!plot) {
        throw new Error('Plot not found')
      }

      let projectCheckQuery = supabase
        .from('projects')
        .select('id')
        .eq('id', plot.project_id)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Access denied')
      }

      const { error } = await supabase
        .from('plots')
        .delete()
        .eq('id', plotId)

      if (error) {
        throw new Error(`Failed to delete plot: ${error.message}`)
      }

      // Emit socket event for live updates
      metaSocket.getSocket()?.emit('inventory-updated', {
        projectId: plot.project_id,
        plotId,
        action: 'delete_plot',
        senderId: user.id
      })

      await this.reorderGrids(plot.project_id, plot.block_id)
    } catch (error) {
      console.error('Error in deletePlot:', error)
      throw error
    }
  }

  /**
   * Re-order grid positions for plots after deletion
   */
  static async reorderGrids(projectId: string, blockId: string | null): Promise<void> {
    // 1. Decrement project.number_of_plots
    const { data: project } = await supabase.from('projects').select('number_of_plots').eq('id', projectId).single()
    if (project) {
      await supabase.from('projects').update({
        number_of_plots: Math.max(0, project.number_of_plots - 1)
      }).eq('id', projectId)
    }

    let cols = 10
    if (blockId) {
      // 2. Decrement block.number_of_plots
      const { data: block } = await supabase.from('blocks').select('number_of_plots').eq('id', blockId).single()
      if (block) {
        const newCount = Math.max(0, block.number_of_plots - 1)
        const rows = Math.ceil(Math.sqrt(newCount)) || 0
        cols = rows > 0 ? Math.ceil(newCount / rows) : 1
        await supabase.from('blocks').update({
          number_of_plots: newCount,
          grid_rows: rows,
          grid_cols: cols
        }).eq('id', blockId)
      }
    } else {
      const newCount = Math.max(0, (project?.number_of_plots || 1) - 1)
      const rows = Math.ceil(Math.sqrt(newCount)) || 0
      cols = rows > 0 ? Math.ceil(newCount / rows) : 1
    }

    // 3. Reorder remaining plots
    let query = supabase.from('plots').select('id, grid_row, grid_col').eq('project_id', projectId)
    if (blockId) {
      query = query.eq('block_id', blockId)
    } else {
      query = query.is('block_id', null)
    }

    const { data: plots } = await query
    if (!plots || plots.length === 0) return

    plots.sort((a, b) => {
      if (a.grid_row === b.grid_row) {
        return a.grid_col - b.grid_col
      }
      return a.grid_row - b.grid_row
    })

    for (let i = 0; i < plots.length; i++) {
      const plot = plots[i]
      const newRow = Math.floor(i / cols)
      const newCol = i % cols

      if (plot.grid_row !== newRow || plot.grid_col !== newCol) {
        await supabase.from('plots').update({
          grid_row: newRow,
          grid_col: newCol,
          updated_at: new Date().toISOString()
        }).eq('id', plot.id)
      }
    }

    // Emit socket event for live updates
    metaSocket.getSocket()?.emit('inventory-updated', {
      projectId,
      action: 'reorder_grids',
      senderId: 'system'
    })
  }

  /**
   * Delete all plots for a project (with safety checks)
   */
  static async deletePlotsByProjectId(
    projectId: string,
    user: CrmUserProfile
  ): Promise<void> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Project not found or access denied')
      }

      // Check for sold or hold plots before deletion
      const { data: protectedPlots } = await supabase
        .from('plots')
        .select('id, plot_number, status')
        .eq('project_id', projectId)
        .in('status', ['sold', 'hold', 'strong_hold'])

      if (protectedPlots && protectedPlots.length > 0) {
        const soldCount = protectedPlots.filter(p => p.status === 'sold').length
        const holdCount = protectedPlots.filter(p => p.status === 'hold' || p.status === 'strong_hold').length

        throw new Error(
          `Cannot delete plots: ${soldCount} plot${soldCount !== 1 ? 's are' : ' is'} sold and ${holdCount} plot${holdCount !== 1 ? 's are' : ' is'} on hold. ` +
          'Please release or handle these plots before clearing all plots.'
        )
      }

      // Delete all plots for this project
      const { error } = await supabase
        .from('plots')
        .delete()
        .eq('project_id', projectId)

      if (error) {
        console.error('Error deleting plots:', error)
        throw new Error(`Failed to delete plots: ${error.message}`)
      }

      // Emit socket event for live updates
      metaSocket.getSocket()?.emit('inventory-updated', {
        projectId,
        action: 'delete_all_plots',
        senderId: user.id
      })
    } catch (error) {
      console.error('Error in deletePlotsByProjectId:', error)
      throw error
    }
  }

  /**
   * Reassign a plot to a block with new grid position
   */
  static async reassignPlotToBlock(
    plotId: string,
    blockId: string | null,
    newGridRow: number,
    newGridCol: number,
    user: CrmUserProfile
  ): Promise<Plot> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Get plot and verify ownership
      const { data: plot } = await supabase
        .from('plots')
        .select('project_id, block_id')
        .eq('id', plotId)
        .single()

      if (!plot) {
        throw new Error('Plot not found')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id')
        .eq('id', plot.project_id)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Access denied')
      }

      // If assigning to a block, validate block and grid position
      if (blockId) {
        // First check if project has any blocks
        const { count: blockCount } = await supabase
          .from('blocks')
          .select('*', { count: 'exact', head: true })
          .eq('project_id', plot.project_id)

        if (blockCount === 0) {
          throw new Error('This project has no blocks. Units cannot be assigned to blocks.')
        }

        const { data: block } = await supabase
          .from('blocks')
          .select('id, grid_rows, grid_cols, number_of_plots, project_id')
          .eq('id', blockId)
          .eq('project_id', plot.project_id)
          .single()

        if (!block) {
          throw new Error('Block not found or does not belong to this project')
        }

        // Validate grid position is within block bounds
        if (newGridRow >= block.grid_rows || newGridCol >= block.grid_cols) {
          throw new Error(`Grid position (${newGridRow}, ${newGridCol}) is out of block bounds (${block.grid_rows}×${block.grid_cols})`)
        }

        // Validate that the grid position maps to a valid cell index (within number_of_plots)
        const cellIndex = newGridRow * block.grid_cols + newGridCol
        if (cellIndex >= block.number_of_plots) {
          throw new Error(`Grid position (${newGridRow}, ${newGridCol}) is beyond the allowed ${block.number_of_plots} plots for this block`)
        }

        // Check if grid position is already occupied in this block
        const { data: existingPosition } = await supabase
          .from('plots')
          .select('id')
          .eq('block_id', blockId)
          .eq('grid_row', newGridRow)
          .eq('grid_col', newGridCol)
          .neq('id', plotId) // Exclude current plot
          .single()

        if (existingPosition) {
          throw new Error(`Grid position (${newGridRow}, ${newGridCol}) is already occupied in this block`)
        }
      } else {
        // If unassigning (blockId is null), validate grid position against project-level grid
        // Check if grid position is already occupied at project level
        const { data: existingPosition } = await supabase
          .from('plots')
          .select('id')
          .eq('project_id', plot.project_id)
          .is('block_id', null)
          .eq('grid_row', newGridRow)
          .eq('grid_col', newGridCol)
          .neq('id', plotId) // Exclude current plot
          .single()

        if (existingPosition) {
          throw new Error(`Grid position (${newGridRow}, ${newGridCol}) is already occupied at project level`)
        }
      }

      // Update plot
      const { data: updatedPlot, error } = await supabase
        .from('plots')
        .update({
          block_id: blockId,
          grid_row: newGridRow,
          grid_col: newGridCol,
          updated_at: new Date().toISOString()
        })
        .eq('id', plotId)
        .select()
        .single()

      if (error) {
        console.error('Error reassigning plot:', error)
        throw new Error(`Failed to reassign plot: ${error.message}`)
      }

      if (!updatedPlot) {
        throw new Error('Failed to reassign plot')
      }

      // Emit socket event for live updates
      metaSocket.getSocket()?.emit('inventory-updated', {
        projectId: plot.project_id,
        plotId,
        action: 'reassign_plot',
        senderId: user.id
      })

      return updatedPlot as Plot
    } catch (error) {
      console.error('Error in reassignPlotToBlock:', error)
      throw error
    }
  }

  /**
   * Bulk reassign multiple plots to blocks
   */
  static async bulkReassignPlotsToBlocks(
    reassignments: Array<{
      plotId: string
      blockId: string | null
      newGridRow: number
      newGridCol: number
    }>,
    user: CrmUserProfile
  ): Promise<Plot[]> {
    try {
      // Reassign plots sequentially to handle dependencies and conflicts
      const results: Plot[] = []
      const errors: Array<{ plotId: string; error: string }> = []

      for (const reassignment of reassignments) {
        try {
          const updatedPlot = await this.reassignPlotToBlock(
            reassignment.plotId,
            reassignment.blockId,
            reassignment.newGridRow,
            reassignment.newGridCol,
            user
          )
          results.push(updatedPlot)
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error'
          errors.push({ plotId: reassignment.plotId, error: errorMessage })
        }
      }

      if (errors.length > 0) {
        const errorMessages = errors.map(e => `Plot ${e.plotId}: ${e.error}`).join('; ')
        throw new Error(`Some plots failed to reassign: ${errorMessages}`)
      }

      return results
    } catch (error) {
      console.error('Error in bulkReassignPlotsToBlocks:', error)
      throw error
    }
  }

  /**
   * Automatically assign unassigned units to a newly created block
   */
  static async autoAssignUnitsToBlock(
    blockId: string,
    blockData: { number_of_plots: number; grid_rows: number; grid_cols: number },
    projectId: string,
    user: CrmUserProfile
  ): Promise<number> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Get all unassigned plots for this project (block_id = null)
      const { data: unassignedPlots, error: fetchError } = await supabase
        .from('plots')
        .select('id, grid_row, grid_col')
        .eq('project_id', projectId)
        .is('block_id', null)
        .order('plot_number', { ascending: true })
        .limit(blockData.number_of_plots)

      if (fetchError) {
        throw new Error(`Failed to fetch unassigned plots: ${fetchError.message}`)
      }

      if (!unassignedPlots || unassignedPlots.length === 0) {
        // No unassigned plots to assign
        return 0
      }

      // Calculate grid positions within the block
      const plotsToAssign = unassignedPlots.slice(0, blockData.number_of_plots)
      const reassignments = plotsToAssign.map((plot, index) => {
        const row = Math.floor(index / blockData.grid_cols)
        const col = index % blockData.grid_cols
        return {
          plotId: plot.id,
          blockId,
          newGridRow: row,
          newGridCol: col
        }
      })

      // Assign plots to the block
      if (reassignments.length > 0) {
        await this.bulkReassignPlotsToBlocks(reassignments, user)
      }

      return reassignments.length
    } catch (error) {
      console.error('Error in autoAssignUnitsToBlock:', error)
      throw error
    }
  }

  /**
   * Get plot at specific grid position
   */
  static async getPlotByGridPosition(
    projectId: string,
    gridRow: number,
    gridCol: number,
    user: CrmUserProfile
  ): Promise<Plot | null> {
    try {
      const isAdministrator = user.role === 'administrator'
      const organizationId = !isAdministrator ? this.getOrganizationId(user) : null

      if (!isAdministrator && !organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify project exists
      let projectCheckQuery = supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)

      if (!isAdministrator) {
        projectCheckQuery = projectCheckQuery.eq('organization_id', organizationId)
      }

      const { data: project } = await projectCheckQuery.single()

      if (!project) {
        throw new Error('Project not found or access denied')
      }

      const { data: plotData, error } = await supabase
        .from('plots')
        .select('*')
        .eq('project_id', projectId)
        .eq('grid_row', gridRow)
        .eq('grid_col', gridCol)
        .single()

      if (error) {
        // If no plot found at this position, return null (not an error)
        if (error.code === 'PGRST116') {
          return null
        }
        console.error('Error fetching plot by grid position:', error)
        throw new Error(`Failed to fetch plot: ${error.message}`)
      }

      return plotData as Plot
    } catch (error) {
      console.error('Error in getPlotByGridPosition:', error)
      throw error
    }
  }
  /**
   * Cleans up expired holds for a list of plots.
   * Modifies plot objects in place and returns an array of update promises.
   */
  static cleanupExpiredHolds(plots: PlotHoldCleanupInput[]): PromiseLike<void>[] {
    const now = new Date()
    const updatesPromises: PromiseLike<void>[] = []

    plots.forEach(plot => {
      let isModified = false
      let newHoldBy: string | string[] | null = plot.hold_by
      let newStatus = plot.status
      let newHoldValidTill = plot.hold_valid_till
      const expiredLeadIds: string[] = []

      if ((plot.status === 'hold' || plot.status === 'strong_hold') && plot.hold_by) {
        try {
          const holdByStr = typeof plot.hold_by === 'string' ? plot.hold_by : JSON.stringify(plot.hold_by)
          if (holdByStr.trim().startsWith('[')) {
            const holds = JSON.parse(holdByStr) as HoldEntry[]

            const validHolds = holds.filter(h => {
              const isExpired = h.till && new Date(h.till) <= now
              if (isExpired && h.lead_id) {
                expiredLeadIds.push(h.lead_id)
              }
              return !isExpired
            })

            if (validHolds.length !== holds.length) {
              isModified = true
              if (validHolds.length === 0) {
                newStatus = 'available'
                newHoldBy = null
                newHoldValidTill = null
              } else {
                newHoldBy = JSON.stringify(validHolds)
                newHoldValidTill = validHolds.reduce((max, h) => {
                  if (!h.till) return max
                  if (!max) return h.till
                  return new Date(h.till) > new Date(max) ? h.till : max
                }, null as string | null)
              }
            }
          } else if (plot.hold_valid_till && new Date(plot.hold_valid_till) <= now) {
            isModified = true
            newStatus = 'available'
            newHoldBy = null
            newHoldValidTill = null

            // For legacy holds, we need to find which leads were holding this plot
            updatesPromises.push(this.removePlotFromAllLeads(plot.id))
          }
        } catch {
          if (plot.hold_valid_till && new Date(plot.hold_valid_till) <= now) {
            isModified = true
            newStatus = 'available'
            newHoldBy = null
            newHoldValidTill = null
            updatesPromises.push(this.removePlotFromAllLeads(plot.id))
          }
        }
      }

      if (isModified) {
        plot.status = newStatus
        plot.hold_by = newHoldBy
        plot.hold_valid_till = newHoldValidTill

        updatesPromises.push(
          supabase.from('plots').update({
            status: newStatus,
            hold_by: newHoldBy,
            hold_valid_till: newHoldValidTill,
            updated_at: new Date().toISOString()
          }).eq('id', plot.id).then()
        )

        expiredLeadIds.forEach(leadId => {
          updatesPromises.push(this.removePlotFromLeadInternal(leadId, plot.id))
        })

        // Emit socket event for live updates
        // Since this is a system-level cleanup, we might not have a user ID
        metaSocket.getSocket()?.emit('inventory-updated', {
          projectId: plot.project_id,
          plotId: plot.id,
          action: 'hold_expired',
          senderId: 'system'
        })
      }
    })

    return updatesPromises
  }

  /**
   * Finds all leads associated with a plot and removes the plot from them.
   * Useful for legacy holds where we don't have lead_id stored in the hold record.
   */
  static async removePlotFromAllLeads(plotId: string): Promise<void> {
    try {
      // Find leads where this plot is assigned
      const { data: leads, error } = await supabase
        .from('leads')
        .select('id, plot_ids, plot_id, primary_plot_id')
        .or(`plot_id.eq.${plotId},primary_plot_id.eq.${plotId},plot_ids.cs.["${plotId}"]`)

      if (error) throw error

      if (leads && leads.length > 0) {
        await Promise.all(leads.map(lead => this.removePlotFromLeadInternal(lead.id, plotId)))
      }
    } catch (error) {
      console.error('Error in removePlotFromAllLeads:', error)
    }
  }

  /**
   * Internal helper to remove a plot from a lead when it's released or hold expires.
   */
  private static async removePlotFromLeadInternal(leadId: string, plotId: string): Promise<void> {
    try {
      // Fetch lead to get current plot IDs and stage
      const { data: lead, error: fetchError } = await supabase
        .from('leads')
        .select('plot_id, primary_plot_id, plot_ids, deal_stage')
        .eq('id', leadId)
        .single()

      if (fetchError || !lead) return

      const existingIds = Array.isArray(lead.plot_ids) ? (lead.plot_ids as string[]) : []
      const nextIds = existingIds.filter(id => id !== plotId)

      const finalPlotId = lead.plot_id === plotId ? (nextIds[0] ?? null) : lead.plot_id
      const finalPrimaryPlotId = lead.primary_plot_id === plotId ? (nextIds[0] ?? null) : lead.primary_plot_id

      const allUnitsReleased = nextIds.length === 0 && !finalPlotId && !finalPrimaryPlotId
      const isNegotiationOrQuotation = lead.deal_stage === 'Negotiation' || lead.deal_stage === 'Quotation'

      const updatePayload: Record<string, unknown> = {
        plot_ids: nextIds,
        plot_id: finalPlotId,
        primary_plot_id: finalPrimaryPlotId
      }

      if (allUnitsReleased && isNegotiationOrQuotation) {
        // Determine new stage if all units are released
        const oldStage = lead.deal_stage
        const newStage = 'Site Visit' // Hardcode 'Site Visit' as requested
        updatePayload.deal_stage = newStage

        // Create timeline event for automatic stage reversion
        try {
          await timelineService.createTimelineEvent({
            lead_id: leadId,
            event_type: 'status_change',
            event_subtype: 'status_updated',
            title: `Deal Stage Changed to ${newStage}`,
            description: `Deal automatically reverted from "${oldStage}" to "${newStage}" because the last unit hold expired.`,
            metadata: {
              old_stage: oldStage,
              new_stage: newStage,
              field: 'deal_stage',
              changed_by: 'System',
              reason: 'Hold expired for last unit',
              auto_reverted: true
            },
            priority: 'normal',
            is_private: false
          })

          // Notify components to refresh
          window.dispatchEvent(new CustomEvent('timelineEventCreated', {
            detail: { leadId }
          }))
        } catch (eventError) {
          console.error('Error creating stage reversion timeline event:', eventError)
        }
      }

      await supabase.from('leads').update(updatePayload).eq('id', leadId)
    } catch (error) {
      console.error('Error removing plot from lead:', error)
    }
  }

  /**
   * Safe formatter for hold_by data for timeline descriptions
   */
  private static formatHoldByForTimeline(holdBy: unknown): string {
    if (!holdBy) return ''

    // If it's already an array
    if (Array.isArray(holdBy)) {
      return holdBy.map(h => {
        if (typeof h === 'string') return h
        if (typeof h === 'object' && h !== null && 'name' in h) return String(h.name)
        return String(h)
      }).join(', ')
    }

    if (typeof holdBy !== 'string') return String(holdBy)

    const trimmed = holdBy.trim()

    // Try to parse as JSON if it looks like an array
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          return parsed.map((h: unknown) => {
            if (typeof h === 'string') return h
            if (typeof h === 'object' && h !== null && 'name' in h) return String((h as { name: unknown }).name)
            return String(h)
          }).join(', ')
        }
      } catch (_e) {
        // ignore
      }
    }

    return trimmed
  }

  /**
   * Safe formatter for status for timeline descriptions
   */
  private static formatStatusForTimeline(status: unknown): string {
    const s = String(status)
    const map: Record<string, string> = {
      available: 'Available',
      sold: UI_TERMINOLOGY.SOLD,
      hold: 'Hold',
      strong_hold: 'Strong Hold',
      registry: 'Registry',
      resell: 'Resell'
    }
    return map[s] || s
  }
}
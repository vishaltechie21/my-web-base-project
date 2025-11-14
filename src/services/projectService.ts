import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  Project,
  Plot,
  ProjectWithPlots,
  CreateProjectData,
  UpdateProjectData,
  CreatePlotData,
  UpdatePlotData
} from '../types/project'

export class ProjectService {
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
   * Get all projects for an organization
   */
  static async getProjects(user: CrmUserProfile): Promise<Project[]> {
    try {
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching projects:', error)
        throw new Error(`Failed to fetch projects: ${error.message}`)
      }

      return (data as Project[]) || []
    } catch (error) {
      console.error('Error in getProjects:', error)
      throw error
    }
  }

  /**
   * Get a single project with all its plots
   */
  static async getProject(projectId: string, user: CrmUserProfile): Promise<ProjectWithPlots> {
    try {
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      // Fetch project
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .eq('organization_id', organizationId)
        .single()

      if (projectError) {
        console.error('Error fetching project:', projectError)
        throw new Error(`Failed to fetch project: ${projectError.message}`)
      }

      if (!projectData) {
        throw new Error('Project not found')
      }

      // Fetch plots for this project
      const { data: plotsData, error: plotsError } = await supabase
        .from('plots')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true })

      if (plotsError) {
        console.error('Error fetching plots:', plotsError)
        throw new Error(`Failed to fetch plots: ${plotsError.message}`)
      }

      return {
        ...(projectData as Project),
        plots: (plotsData as Plot[]) || []
      }
    } catch (error) {
      console.error('Error in getProject:', error)
      throw error
    }
  }

  /**
   * Create a new project (no plots initialized - grid starts empty)
   */
  static async createProject(data: CreateProjectData, user: CrmUserProfile): Promise<Project> {
    try {
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      // Only organizations can create projects
      if (user.role !== 'organization') {
        throw new Error('Only organizations can create projects')
      }

      // Validate number_of_plots
      if (!data.number_of_plots || data.number_of_plots < 1 || data.number_of_plots === 0) {
        throw new Error('Number of plots must be at least 1')
      }

      const { data: projectData, error } = await supabase
        .from('projects')
        .insert({
          organization_id: organizationId,
          name: data.name,
          description: data.description || null,
          address: data.address,
          number_of_plots: data.number_of_plots,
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
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      // Only organizations can update projects
      if (user.role !== 'organization') {
        throw new Error('Only organizations can update projects')
      }

      // Validate number_of_plots if it's being updated
      if (data.number_of_plots !== undefined && (data.number_of_plots < 1 || data.number_of_plots === 0)) {
        throw new Error('Number of plots must be at least 1')
      }

      // Verify project belongs to organization
      const { data: existingProject } = await supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)
        .eq('organization_id', organizationId)
        .single()

      if (!existingProject) {
        throw new Error('Project not found or access denied')
      }

      const { data: projectData, error } = await supabase
        .from('projects')
        .update(data)
        .eq('id', projectId)
        .eq('organization_id', organizationId)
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
   * Create a new plot at specific grid position
   */
  static async createPlot(
    projectId: string,
    data: CreatePlotData,
    user: CrmUserProfile
  ): Promise<Plot> {
    try {
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify project belongs to organization
      const { data: project } = await supabase
        .from('projects')
        .select('id, number_of_plots')
        .eq('id', projectId)
        .eq('organization_id', organizationId)
        .single()

      if (!project) {
        throw new Error('Project not found or access denied')
      }

      // Validate grid position is within bounds
      if (data.grid_row >= project.number_of_plots || data.grid_col >= project.number_of_plots) {
        throw new Error('Grid position is out of bounds')
      }

      // Check if plot number already exists in this project
      const { data: existingPlotNumber } = await supabase
        .from('plots')
        .select('id')
        .eq('project_id', projectId)
        .eq('plot_number', data.plot_number)
        .single()

      if (existingPlotNumber) {
        throw new Error(`Plot number "${data.plot_number}" already exists in this project`)
      }

      // Check if grid position is already occupied
      const { data: existingPosition } = await supabase
        .from('plots')
        .select('id')
        .eq('project_id', projectId)
        .eq('grid_row', data.grid_row)
        .eq('grid_col', data.grid_col)
        .single()

      if (existingPosition) {
        throw new Error('This grid position is already occupied')
      }

      const { data: plotData, error } = await supabase
        .from('plots')
        .insert({
          project_id: projectId,
          plot_number: data.plot_number,
          grid_row: data.grid_row,
          grid_col: data.grid_col,
          status: data.status,
          sold_to: data.sold_to || null,
          sold_by: data.sold_by || null,
          plot_size: data.plot_size || null,
          price: data.price || null,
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

      return plotData as Plot
    } catch (error) {
      console.error('Error in createPlot:', error)
      throw error
    }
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
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify plot exists and get project_id
      const { data: plot } = await supabase
        .from('plots')
        .select('project_id')
        .eq('id', plotId)
        .single()

      if (!plot) {
        throw new Error('Plot not found')
      }

      // Verify project belongs to organization
      const { data: project } = await supabase
        .from('projects')
        .select('id')
        .eq('id', plot.project_id)
        .eq('organization_id', organizationId)
        .single()

      if (!project) {
        throw new Error('Access denied')
      }

      // If updating plot_number, check for uniqueness
      if (data.plot_number) {
        const { data: existingPlotNumber } = await supabase
          .from('plots')
          .select('id')
          .eq('project_id', plot.project_id)
          .eq('plot_number', data.plot_number)
          .neq('id', plotId)
          .single()

        if (existingPlotNumber) {
          throw new Error(`Plot number "${data.plot_number}" already exists in this project`)
        }
      }

      const { data: plotData, error } = await supabase
        .from('plots')
        .update(data)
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
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify plot exists and get project_id
      const { data: plot } = await supabase
        .from('plots')
        .select('project_id')
        .eq('id', plotId)
        .single()

      if (!plot) {
        throw new Error('Plot not found')
      }

      // Verify project belongs to organization
      const { data: project } = await supabase
        .from('projects')
        .select('id')
        .eq('id', plot.project_id)
        .eq('organization_id', organizationId)
        .single()

      if (!project) {
        throw new Error('Access denied')
      }

      const { error } = await supabase
        .from('plots')
        .delete()
        .eq('id', plotId)

      if (error) {
        console.error('Error deleting plot:', error)
        throw new Error(`Failed to delete plot: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in deletePlot:', error)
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
      const organizationId = this.getOrganizationId(user)
      if (!organizationId) {
        throw new Error('Organization ID not found')
      }

      // Verify project belongs to organization
      const { data: project } = await supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)
        .eq('organization_id', organizationId)
        .single()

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
}


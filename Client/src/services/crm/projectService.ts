import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import { metaSocket } from '@core/realtime/socket'
import { UploadService } from '@shared/api/uploadService'
import type {
  Project,
  Block,
  Plot,
  ProjectWithPlots,
  CreateProjectData,
  UpdateProjectData,
  CreatePlotData,
  UpdatePlotData,
  CreateBlockData,
  UpdateBlockData,
  OverdueUnit,
  OverduePriceUnit,
  PlotHoldCleanupInput
} from '../../types/project'

/** Terminology for the UI */
const UI_TERMINOLOGY = {
  SOLD: 'Sold'
}

export class ProjectService {
  private static notifyInventoryUpdated(detail: {
    projectId?: string
    plotId?: string
    action: string
    senderId: string
  }) {
    metaSocket.getSocket()?.emit('inventory-updated', detail)
    window.dispatchEvent(new CustomEvent('inventoryUpdated', { detail }))
  }

  /**
   * Helper to get common headers for API calls
   */
  private static getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Helper to extract organization ID from user profile
   */
  private static getOrganizationId(user: CrmUserProfile): string | null {
    if (user.role === 'organization') return user.id
    return user.organization_id || null
  }

  /**
   * Get all projects for an organization based on logged-in user
   */
  static async getProjects(_user: CrmUserProfile, includeHidden = false): Promise<Project[]> {
    try {
      const url = new URL(`${API_BASE_URL}/api/projects`)
      // const url = new URL(`/api/projects`)
      if (includeHidden) url.searchParams.append('includeHidden', 'true')

      const response = await fetch(url.toString(), {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        throw new Error('Failed to fetch projects')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in getProjects:', error)
      throw error
    }
  }

  /**
   * Get all projects for a specific organization ID
   */
  static async getProjectsForOrganizationId(organizationId: string, includeHidden = false): Promise<Project[]> {
    try {
      const url = new URL(`${API_BASE_URL}/api/projects`)
      // const url = new URL(`/api/projects`)
      url.searchParams.append('organizationId', organizationId)
      if (includeHidden) url.searchParams.append('includeHidden', 'true')

      const response = await fetch(url.toString(), {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        throw new Error('Failed to fetch projects for organization')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in getProjectsForOrganizationId:', error)
      throw error
    }
  }

  /**
   * Get a single project with all its plots
   */
  static async getProject(projectId: string, _user: CrmUserProfile): Promise<ProjectWithPlots> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        throw new Error('Project not found or access denied')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in getProject:', error)
      throw error
    }
  }

  /**
   * Get overdue strong hold units for the current user
   */
  static async getOverdueUnits(_user: CrmUserProfile): Promise<OverdueUnit[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/overdue-units`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        throw new Error('Failed to fetch overdue units')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in getOverdueUnits:', error)
      throw error
    }
  }

  /**
   * Get overdue price units (admin only) - booked units past their overdue price date
   */
  static async getOverduePriceUnits(_user: CrmUserProfile): Promise<OverduePriceUnit[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/overdue-price-units`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        throw new Error('Failed to fetch overdue price units')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in getOverduePriceUnits:', error)
      throw error
    }
  }

  /**
   * Create a new project
   */
  static async createProject(data: CreateProjectData, user: CrmUserProfile, logoFile?: File): Promise<Project> {
    try {
      const organizationId = this.getOrganizationId(user)
      if (!organizationId && user.role !== 'administrator') {
        throw new Error('Organization ID not found')
      }

      let logoUrl = data.logo_url
      if (logoFile) {
        logoUrl = await UploadService.uploadFile(logoFile, `projects/${organizationId || 'admin'}/logos`)
      }

      const response = await fetch(`${API_BASE_URL}/api/projects`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ ...data, logo_url: logoUrl })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create project')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in createProject:', error)
      throw error
    }
  }

  /**
   * Update project details
   */
  static async updateProject(projectId: string, data: UpdateProjectData, user: CrmUserProfile, logoFile?: File): Promise<Project> {
    try {
      const organizationId = this.getOrganizationId(user)
      let logoUrl = data.logo_url
      if (logoFile) {
        logoUrl = await UploadService.uploadFile(logoFile, `projects/${organizationId || 'admin'}/logos`)
      }

      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify({ ...data, logo_url: logoUrl })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update project')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in updateProject:', error)
      throw error
    }
  }

  /**
   * Delete a project
   */
  static async deleteProject(projectId: string, _user: CrmUserProfile): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete project')
      }
    } catch (error) {
      console.error('Error in deleteProject:', error)
      throw error
    }
  }

  /**
   * Block management
   */
  static async getBlocks(projectId: string, _user: CrmUserProfile): Promise<Block[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/blocks`, {
        headers: this.getHeaders()
      })

      if (!response.ok) throw new Error('Failed to fetch blocks')
      return await response.json()
    } catch (error) {
      console.error('Error in getBlocks:', error)
      throw error
    }
  }

  static async createBlock(projectId: string, data: CreateBlockData, _user: CrmUserProfile): Promise<Block> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/blocks`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create block')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in createBlock:', error)
      throw error
    }
  }

  static async updateBlock(blockId: string, data: UpdateBlockData, _user: CrmUserProfile): Promise<Block> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/blocks/${blockId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update block')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in updateBlock:', error)
      throw error
    }
  }

  static async deleteBlock(blockId: string, _user: CrmUserProfile): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/blocks/${blockId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete block')
      }
    } catch (error) {
      console.error('Error in deleteBlock:', error)
      throw error
    }
  }

  /**
   * Plot management
   */
  static async createPlot(projectId: string, data: CreatePlotData, user: CrmUserProfile): Promise<Plot> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/plots`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create plot')
      }

      const plot = await response.json()

      this.notifyInventoryUpdated({
        projectId,
        plotId: plot.id,
        action: 'create_plot',
        senderId: user.id
      })

      return plot
    } catch (error) {
      console.error('Error in createPlot:', error)
      throw error
    }
  }

  static async updatePlot(plotId: string, data: UpdatePlotData, user: CrmUserProfile): Promise<Plot> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/plots/${plotId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update plot')
      }

      const plot = await response.json()

      this.notifyInventoryUpdated({
        projectId: plot.project_id,
        plotId,
        action: 'update_plot',
        senderId: user.id
      })

      return plot
    } catch (error) {
      console.error('Error in updatePlot:', error)
      throw error
    }
  }

  /**
   * Upload project logo
   */
  static async uploadProjectLogo(projectId: string, file: File, user: CrmUserProfile): Promise<string> {
    const organizationId = this.getOrganizationId(user)
    const logoUrl = await UploadService.uploadFile(file, `projects/${organizationId || 'admin'}/logos`)

    // Update project with logo URL
    const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ logo_url: logoUrl })
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error || 'Failed to update project logo')
    }

    return logoUrl
  }

  /**
   * Release a unit from hold status
   * @param plotId - The plot/unit ID to release
   * @param user - The user profile performing the release
   * @param requesterName - Optional: The name of the requester (for timeline event)
   * @param leadId - REQUIRED: The lead ID to release hold for. Only removes that specific lead's hold entry
   */
  static async releaseUnitFromHold(plotId: string, user: CrmUserProfile, requesterName?: string, leadId?: string): Promise<Plot> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/release-unit`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          plotId,
          requesterName: requesterName || user.name,
          leadId
        })
      })

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Failed to release unit hold' }))
        throw new Error(error.error || 'Failed to release unit hold')
      }

      this.notifyInventoryUpdated({
        plotId,
        action: 'release_hold',
        senderId: user.id
      })

      // Return a minimal plot object - the actual data will be refreshed by the calling component
      return { id: plotId, status: 'available' } as Plot
    } catch (error) {
      console.error('Error in releaseUnitFromHold:', error)
      throw error
    }
  }

  static async deletePlot(plotId: string, user: CrmUserProfile): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/plots/${plotId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete plot')
      }

      this.notifyInventoryUpdated({
        projectId: 'unknown', // Backend should handle broad updates or client can fetch parent
        plotId,
        action: 'delete_plot',
        senderId: user.id
      })
    } catch (error) {
      console.error('Error in deletePlot:', error)
      throw error
    }
  }

  static async deletePlotsByProjectId(projectId: string, user: CrmUserProfile): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/plots-all`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete all plots')
      }

      this.notifyInventoryUpdated({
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
   * Grid management
   */
  static async reorderGrids(projectId: string, blockId: string | null): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/reorder-grids`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ projectId, blockId })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to reorder grids')
      }
    } catch (error) {
      console.error('Error in reorderGrids:', error)
      throw error
    }
  }

  static async reassignPlotToBlock(plotId: string, blockId: string | null, gridRow: number, gridCol: number, user: CrmUserProfile): Promise<Plot> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/reassign-plot`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ plotId, blockId, gridRow, gridCol })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to reassign plot')
      }

      const plot = await response.json()

      this.notifyInventoryUpdated({
        projectId: plot.project_id,
        plotId,
        action: 'reassign_plot',
        senderId: user.id
      })

      return plot
    } catch (error) {
      console.error('Error in reassignPlotToBlock:', error)
      throw error
    }
  }

  static async autoAssignUnitsToBlock(blockId: string, blockData: { number_of_plots: number, grid_cols: number }, projectId: string, _user: CrmUserProfile): Promise<number> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/projects/auto-assign-units`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ blockId, blockData, projectId })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to auto-assign units')
      }

      const { count } = await response.json()
      return count
    } catch (error) {
      console.error('Error in autoAssignUnitsToBlock:', error)
      throw error
    }
  }

  /**
   * Find next available grid position for a plot in a project/block
   */
  static async findNextAvailableGridPosition(projectId: string, blockId?: string): Promise<{ row: number; col: number }> {
    try {
      const url = new URL(`${API_BASE_URL}/api/projects/next-grid-position`)
      url.searchParams.append('projectId', projectId)
      if (blockId) url.searchParams.append('blockId', blockId)

      const response = await fetch(url.toString(), {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to find next grid position')
      }

      return await response.json()
    } catch (error) {
      console.error('Error in findNextAvailableGridPosition:', error)
      throw error
    }
  }

  /**
   * Calculations & Terminology
   */
  static cleanupExpiredHolds(_plots: PlotHoldCleanupInput[]): PromiseLike<void>[] {
    return []
  }

  static calculateGridDimensions(totalPlots: number): { rows: number; cols: number } {
    if (totalPlots <= 0) return { rows: 0, cols: 0 }
    const cols = 5
    const rows = Math.ceil(totalPlots / cols)
    return { rows, cols }
  }

  static formatStatusForTimeline(status: unknown): string {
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

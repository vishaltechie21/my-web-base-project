// Plot status enum matching database
export type PlotStatus = 'available' | 'sold' | 'hold' | 'strong_hold'

// Project interface matching database schema
export interface Project {
  id: string
  organization_id: string
  name: string
  description: string | null
  address: string
  number_of_plots: number
  created_at: string
  updated_at: string
}

// Plot interface matching database schema
export interface Plot {
  id: string
  project_id: string
  plot_number: string
  grid_row: number
  grid_col: number
  status: PlotStatus
  sold_to: string | null
  sold_by: string | null
  plot_size: string | null
  price: number | null
  created_at: string
  updated_at: string
}

// Project with plots (for detail view)
export interface ProjectWithPlots extends Project {
  plots: Plot[]
}

// Form data interfaces
export interface CreateProjectData {
  name: string
  description?: string
  address: string
  number_of_plots: number
}

export interface UpdateProjectData {
  name?: string
  description?: string
  address?: string
  number_of_plots?: number
}

export interface CreatePlotData {
  plot_number: string
  grid_row: number
  grid_col: number
  status: PlotStatus
  sold_to?: string
  sold_by?: string
  plot_size?: string
  price?: number
}

export interface UpdatePlotData {
  plot_number?: string
  status?: PlotStatus
  sold_to?: string
  sold_by?: string
  plot_size?: string
  price?: number
}


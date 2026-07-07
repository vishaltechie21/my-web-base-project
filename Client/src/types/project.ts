export type PlotStatus = 'available' | 'sold' | 'hold' | 'strong_hold' | 'registry' | 'resell' | 'empty'

export interface HoldEntry {
  name: string
  till: string | null
  lead_id?: string
  leadId?: string
  agent_id?: string
  agentId?: string
  otp_verified?: boolean
}

export interface OverdueUnit extends Plot {
  projects: { id: string, name: string, organization_id?: string }
  blocks: { id: string, name: string } | null
  leads: { id: string, full_name: string, deal_stage: string }[]
}

export interface OverduePriceUnit {
  id: string
  plot_number: string
  status: string
  price: number | null
  overdue_price_date: string | null
  overdue_price: number | null
  project_name: string
  block_name: string | null
}

// Project interface matching database schema
export interface Project {
  id: string
  organization_id: string
  name: string
  description: string | null
  address: string
  number_of_plots: number
  is_hidden?: boolean
  logo_url?: string | null
  created_at: string
  updated_at: string
}

// Block interface matching database schema
export interface Block {
  id: string
  project_id: string
  name: string
  number_of_plots: number
  grid_rows: number
  grid_cols: number
  plot_number_series_start: string | null
  created_at: string
  updated_at: string
}

/** Minimal plot shape required for cleanupExpiredHolds (mutated in place). */
export interface PlotHoldCleanupInput {
  id: string
  project_id: string
  status: string
  hold_by: string | string[] | null
  hold_valid_till: string | null
}

// Plot interface matching database schema
export interface Plot {
  id: string
  project_id: string
  block_id: string | null
  plot_number: string
  unit_location: string | null
  unit_description: string | null
  grid_row: number
  grid_col: number
  status: PlotStatus
  sold_to: string | null
  sold_by: string | null
  hold_by: string | string[] | null
  hold_valid_till: string | null
  plot_size: string | null
  width: number | null
  length: number | null
  dimension_unit: string | null
  price: number | null
  registry_date: string | null
  sold_date: string | null
  registry_name: string | null
  expected_registry_date: string | null
  overdue_price_date: string | null
  overdue_price: number | null
  created_at: string
  updated_at: string
}

// Project with plots (for detail view)
// blocks array is included but can be empty for projects without blocks (backward compatible)
export interface ProjectWithPlots extends Project {
  assigned_agents: never[]
  plots: Plot[]
  blocks: Block[]
}

// Form data interfaces
export interface CreateProjectData {
  name: string
  description?: string
  address: string
  number_of_plots: number
  is_hidden?: boolean
  logo_url?: string | null
  blocks?: CreateBlockData[]
}

export interface UpdateProjectData {
  name?: string
  description?: string
  address?: string
  number_of_plots?: number
  is_hidden?: boolean | null
  logo_url?: string | null
}

export interface CreatePlotData {
  plot_number: string
  grid_row: number
  grid_col: number
  status: PlotStatus
  unit_location: string
  unit_description?: string
  block_id?: string
  sold_to?: string | null
  sold_by?: string | null
  hold_by?: string | string[] | null
  hold_valid_till?: string | null
  plot_size?: string
  width?: number
  length?: number
  dimension_unit?: string
  price?: number
  registry_date?: string | null
  sold_date?: string | null
  registry_name?: string | null
  expected_registry_date?: string | null
  overdue_price_date?: string | null
  overdue_price?: number | null
}

export interface UpdatePlotData {
  plot_number?: string
  unit_location?: string
  unit_description?: string
  status?: PlotStatus
  block_id?: string
  sold_to?: string | null
  sold_by?: string | null
  hold_by?: string | string[] | null
  hold_valid_till?: string | null
  plot_size?: string
  width?: number
  length?: number
  dimension_unit?: string
  price?: number
  registry_date?: string | null
  sold_date?: string | null
  registry_name?: string | null
  expected_registry_date?: string | null
  overdue_price_date?: string | null
  overdue_price?: number | null
  updated_at?: string
  exclude_lead_id?: string
}

// Block form data interfaces
export interface CreateBlockData {
  name: string
  number_of_plots: number
  grid_rows: number
  grid_cols: number
  plot_number_series_start?: string
}

export interface UpdateBlockData {
  name?: string
  number_of_plots?: number
  grid_rows?: number
  grid_cols?: number
  plot_number_series_start?: string
}

// Project Agent Assignment interface matching database schema
export interface ProjectAgent {
  id: string
  project_id: string
  agent_id: string
  is_active: boolean
  created_at: string
  updated_at: string
}

// Plot status enum matching database
export type PlotStatus = 'available' | 'sold' | 'hold' | 'strong_hold' | 'registry';

// Project interface matching database schema
export interface Project {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  address: string;
  number_of_plots: number;
  created_at: string;
  updated_at: string;
}

// Block interface matching database schema
export interface Block {
  id: string;
  project_id: string;
  name: string;
  number_of_plots: number;
  grid_rows: number;
  grid_cols: number;
  plot_number_series_start: string | null;
  created_at: string;
  updated_at: string;
}

// Plot interface matching database schema
export interface Plot {
  id: string;
  project_id: string;
  block_id: string | null;
  plot_number: string;
  unit_location: string | null;
  unit_description: string | null;
  grid_row: number;
  grid_col: number;
  status: PlotStatus;
  sold_to: string | null;
  sold_by: string | null;
  hold_by: string | null;
  hold_valid_till: string | null;
  plot_size: string | null;
  width: number | null;
  length: number | null;
  dimension_unit: string | null;
  price: number | null;
  created_at: string;
  updated_at: string;
}

// Project with plots (for detail view)
export interface ProjectWithPlots extends Project {
  plots: Plot[];
  blocks: Block[];
}


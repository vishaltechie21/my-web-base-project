-- Migration: Create Blocks Table and Add Block Support to Plots
-- This migration creates the blocks/sectors table and adds block_id to plots table
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer

-- 1) Create blocks table
CREATE TABLE IF NOT EXISTS public.blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  number_of_plots integer NOT NULL CHECK (number_of_plots > 0),
  grid_rows integer NOT NULL CHECK (grid_rows > 0),
  grid_cols integer NOT NULL CHECK (grid_cols > 0),
  plot_number_series_start text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, name)
);

-- 2) Add block_id column to plots table (nullable for backward compatibility)
ALTER TABLE public.plots 
  ADD COLUMN IF NOT EXISTS block_id uuid REFERENCES public.blocks(id) ON DELETE SET NULL;

-- 3) Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_blocks_project_id ON public.blocks(project_id);
CREATE INDEX IF NOT EXISTS idx_plots_block_id ON public.plots(block_id);

-- 4) Create partial unique index for block-specific grid positions
-- This ensures unique (grid_row, grid_col) within each block when block_id is set
-- Existing UNIQUE (project_id, grid_row, grid_col) constraint remains for backward compatibility
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_block_grid_position 
  ON public.plots(block_id, grid_row, grid_col) 
  WHERE block_id IS NOT NULL;

-- 5) Add helpful comments for documentation
COMMENT ON TABLE public.blocks IS 'Blocks/sectors within a project that organize plots into separate grids';
COMMENT ON COLUMN public.blocks.project_id IS 'Reference to the parent project';
COMMENT ON COLUMN public.blocks.name IS 'Name of the block/sector (e.g., "Block A", "Sector 1")';
COMMENT ON COLUMN public.blocks.number_of_plots IS 'Number of plots allocated to this block';
COMMENT ON COLUMN public.blocks.grid_rows IS 'Number of rows in the grid for this block (user-specified)';
COMMENT ON COLUMN public.blocks.grid_cols IS 'Number of columns in the grid for this block (user-specified)';
COMMENT ON COLUMN public.blocks.plot_number_series_start IS 'Starting plot number series for reference (e.g., "A-1", "1", "B-101")';
COMMENT ON COLUMN public.blocks.updated_at IS 'Last update timestamp, maintained by application layer';
COMMENT ON COLUMN public.plots.block_id IS 'Reference to the block/sector this plot belongs to (nullable for backward compatibility with projects without blocks)';


-- Migration: Create Projects and Plots Tables for Inventory Management
-- This migration creates tables for real estate project and plot inventory management
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer

-- 1) Create plot_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'plot_status') THEN
    CREATE TYPE public.plot_status AS ENUM ('available', 'sold', 'hold', 'strong_hold');
  END IF;
END $$;

-- 2) Create projects table
CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  address text NOT NULL,
  number_of_plots integer NOT NULL CHECK (number_of_plots > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3) Create plots table
CREATE TABLE IF NOT EXISTS public.plots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  plot_number text NOT NULL,
  grid_row integer NOT NULL CHECK (grid_row >= 0),
  grid_col integer NOT NULL CHECK (grid_col >= 0),
  status public.plot_status NOT NULL DEFAULT 'available',
  sold_to text,
  sold_by text,
  plot_size text,
  price numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, grid_row, grid_col),
  UNIQUE (project_id, plot_number)
);

-- 4) Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_projects_organization_id ON public.projects(organization_id);
CREATE INDEX IF NOT EXISTS idx_plots_project_id ON public.plots(project_id);
CREATE INDEX IF NOT EXISTS idx_plots_status ON public.plots(status);
CREATE INDEX IF NOT EXISTS idx_plots_project_grid_position ON public.plots(project_id, grid_row, grid_col);
CREATE INDEX IF NOT EXISTS idx_plots_plot_number ON public.plots(project_id, plot_number);

-- 5) Add helpful comments for documentation
COMMENT ON TABLE public.projects IS 'Real estate projects managed by organizations';
COMMENT ON COLUMN public.projects.organization_id IS 'Reference to the organization that owns this project';
COMMENT ON COLUMN public.projects.name IS 'Name of the project';
COMMENT ON COLUMN public.projects.description IS 'Detailed description of the project';
COMMENT ON COLUMN public.projects.address IS 'Physical address of the project';
COMMENT ON COLUMN public.projects.number_of_plots IS 'Determines grid size: n×n grid where n = number_of_plots (e.g., 20 plots = 20×20 = 400 boxes)';
COMMENT ON TABLE public.plots IS 'Individual plots within a project with status tracking';
COMMENT ON COLUMN public.plots.project_id IS 'Reference to the parent project';
COMMENT ON COLUMN public.plots.plot_number IS 'Unique plot number/identifier within the project (e.g., "Plot No. 1", "A-1")';
COMMENT ON COLUMN public.plots.grid_row IS 'Row position in the n×n grid (0-indexed)';
COMMENT ON COLUMN public.plots.grid_col IS 'Column position in the n×n grid (0-indexed)';
COMMENT ON COLUMN public.plots.status IS 'Current status: available, sold, hold, or strong_hold';
COMMENT ON COLUMN public.plots.sold_to IS 'Name of the buyer (when status is sold)';
COMMENT ON COLUMN public.plots.sold_by IS 'Name of the salesperson who sold the plot';
COMMENT ON COLUMN public.plots.plot_size IS 'Size of the plot (e.g., "1200 sq ft")';
COMMENT ON COLUMN public.plots.price IS 'Price at which the plot was sold';


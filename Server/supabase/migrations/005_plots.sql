-- 005_plots.sql
-- CRM: table plots

BEGIN;

CREATE TABLE IF NOT EXISTS public.plots (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  plot_number text NOT NULL,
  grid_row integer NOT NULL,
  grid_col integer NOT NULL,
  status public.plot_status NOT NULL DEFAULT 'available',
  sold_to text,
  sold_by text,
  plot_size text,
  price numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  block_id uuid,
  hold_by text,
  width numeric,
  length numeric,
  dimension_unit text,
  hold_valid_till timestamptz,
  unit_location text,
  unit_description text,
  registry_date timestamptz,
  sold_date date,
  registry_name text,
  expected_registry_date date,
  overdue_price_date timestamptz,
  overdue_price numeric,
  CONSTRAINT plots_pkey PRIMARY KEY (id),
  CONSTRAINT plots_grid_col_check CHECK (grid_col >= 0),
  CONSTRAINT plots_grid_row_check CHECK (grid_row >= 0),
  CONSTRAINT plots_block_id_fkey FOREIGN KEY (block_id) REFERENCES public.blocks(id) ON DELETE SET NULL,
  CONSTRAINT plots_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_plots_project_id ON public.plots (project_id);
CREATE INDEX IF NOT EXISTS idx_plots_status ON public.plots (status);
CREATE INDEX IF NOT EXISTS idx_plots_project_grid_position ON public.plots (project_id, grid_row, grid_col);
CREATE INDEX IF NOT EXISTS idx_plots_plot_number ON public.plots (project_id, plot_number);
CREATE INDEX IF NOT EXISTS idx_plots_block_id ON public.plots (block_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_block_grid_position ON public.plots (block_id, grid_row, grid_col)
  WHERE block_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_plots_hold_by ON public.plots (hold_by)
  WHERE hold_by IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_project_grid_position_no_block ON public.plots (project_id, grid_row, grid_col)
  WHERE block_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_block_plot_number ON public.plots (block_id, plot_number)
  WHERE block_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_project_plot_number_no_block ON public.plots (project_id, plot_number)
  WHERE block_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_plots_overdue_price_date ON public.plots (overdue_price_date)
  WHERE overdue_price_date IS NOT NULL;

COMMIT;

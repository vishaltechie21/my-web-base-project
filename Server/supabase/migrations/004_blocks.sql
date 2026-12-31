-- 004_blocks.sql
-- CRM: table blocks

BEGIN;

CREATE TABLE IF NOT EXISTS public.blocks (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  name text NOT NULL,
  number_of_plots integer NOT NULL,
  grid_rows integer NOT NULL,
  grid_cols integer NOT NULL,
  plot_number_series_start text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blocks_pkey PRIMARY KEY (id),
  CONSTRAINT blocks_project_id_name_key UNIQUE (project_id, name),
  CONSTRAINT blocks_grid_cols_check CHECK (grid_cols > 0),
  CONSTRAINT blocks_grid_rows_check CHECK (grid_rows > 0),
  CONSTRAINT blocks_number_of_plots_check CHECK (number_of_plots > 0),
  CONSTRAINT blocks_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_blocks_project_id ON public.blocks (project_id);

COMMIT;

create table public.plots (
  id uuid not null default gen_random_uuid (),
  project_id uuid not null,
  plot_number text not null,
  grid_row integer not null,
  grid_col integer not null,
  status public.plot_status not null default 'available'::plot_status,
  sold_to text null,
  sold_by text null,
  plot_size text null,
  price numeric null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  block_id uuid null,
  hold_by text null,
  width numeric null,
  length numeric null,
  dimension_unit text null,
  hold_valid_till timestamp with time zone null,
  unit_location text null,
  unit_description text null,
  registry_date timestamp with time zone null,
  sold_date date null,
  registry_name text null,
  expected_registry_date date null,
  constraint plots_pkey primary key (id),
  constraint plots_block_id_fkey foreign KEY (block_id) references blocks (id) on delete set null,
  constraint plots_project_id_fkey foreign KEY (project_id) references projects (id) on delete CASCADE,
  constraint plots_grid_col_check check ((grid_col >= 0)),
  constraint plots_grid_row_check check ((grid_row >= 0))
) TABLESPACE pg_default;

create index IF not exists idx_plots_project_id on public.plots using btree (project_id) TABLESPACE pg_default;

create index IF not exists idx_plots_status on public.plots using btree (status) TABLESPACE pg_default;

create index IF not exists idx_plots_project_grid_position on public.plots using btree (project_id, grid_row, grid_col) TABLESPACE pg_default;

create index IF not exists idx_plots_plot_number on public.plots using btree (project_id, plot_number) TABLESPACE pg_default;

create index IF not exists idx_plots_block_id on public.plots using btree (block_id) TABLESPACE pg_default;

create unique INDEX IF not exists idx_plots_block_grid_position on public.plots using btree (block_id, grid_row, grid_col) TABLESPACE pg_default
where
  (block_id is not null);

create index IF not exists idx_plots_hold_by on public.plots using btree (hold_by) TABLESPACE pg_default
where
  (hold_by is not null);

create unique INDEX IF not exists idx_plots_project_grid_position_no_block on public.plots using btree (project_id, grid_row, grid_col) TABLESPACE pg_default
where
  (block_id is null);

create unique INDEX IF not exists idx_plots_block_plot_number on public.plots using btree (block_id, plot_number) TABLESPACE pg_default
where
  (block_id is not null);

create unique INDEX IF not exists idx_plots_project_plot_number_no_block on public.plots using btree (project_id, plot_number) TABLESPACE pg_default
where
  (block_id is null);
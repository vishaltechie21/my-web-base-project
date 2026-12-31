create table public.blocks (
  id uuid not null default gen_random_uuid (),
  project_id uuid not null,
  name text not null,
  number_of_plots integer not null,
  grid_rows integer not null,
  grid_cols integer not null,
  plot_number_series_start text null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint blocks_pkey primary key (id),
  constraint blocks_project_id_name_key unique (project_id, name),
  constraint blocks_project_id_fkey foreign KEY (project_id) references projects (id) on delete CASCADE,
  constraint blocks_grid_cols_check check ((grid_cols > 0)),
  constraint blocks_grid_rows_check check ((grid_rows > 0)),
  constraint blocks_number_of_plots_check check ((number_of_plots > 0))
) TABLESPACE pg_default;

create index IF not exists idx_blocks_project_id on public.blocks using btree (project_id) TABLESPACE pg_default;
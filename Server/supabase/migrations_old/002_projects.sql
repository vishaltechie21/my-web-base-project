create table public.projects (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  name text not null,
  description text null,
  address text not null,
  number_of_plots integer not null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  is_hidden boolean null default false,
  logo_url text null,
  constraint projects_pkey primary key (id),
  constraint projects_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint projects_number_of_plots_check check ((number_of_plots > 0))
) TABLESPACE pg_default;

create index IF not exists idx_projects_organization_id on public.projects using btree (organization_id) TABLESPACE pg_default;
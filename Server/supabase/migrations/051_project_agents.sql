create table public.project_agents (
  id uuid not null default gen_random_uuid (),
  project_id uuid not null,
  agent_id uuid not null,
  is_active boolean null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint project_agents_pkey primary key (id),
  constraint project_agents_project_id_agent_id_key unique (project_id, agent_id),
  constraint project_agents_agent_id_fkey foreign KEY (agent_id) references users (id) on delete CASCADE,
  constraint project_agents_project_id_fkey foreign KEY (project_id) references projects (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_project_agents_project_id on public.project_agents using btree (project_id) TABLESPACE pg_default;

create index IF not exists idx_project_agents_agent_id on public.project_agents using btree (agent_id) TABLESPACE pg_default;

create index IF not exists idx_project_agents_is_active on public.project_agents using btree (is_active) TABLESPACE pg_default;

create index IF not exists idx_project_agents_project_agent_active on public.project_agents using btree (project_id, agent_id, is_active) TABLESPACE pg_default;
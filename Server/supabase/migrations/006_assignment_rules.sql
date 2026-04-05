create table public.assignment_rules (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  rule_name text not null,
  description text null,
  is_active boolean null default true,
  is_default boolean null default false,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  assignment_method text not null default 'round_robin'::text,
  project_id uuid null,
  constraint assignment_rules_pkey primary key (id),
  constraint assignment_rules_organization_id_rule_name_key unique (organization_id, rule_name),
  constraint assignment_rules_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint assignment_rules_project_id_fkey foreign KEY (project_id) references projects (id) on delete set null,
  constraint check_assignment_method check (
    (
      assignment_method = any (
        array[
          'round_robin'::text,
          'load_based'::text,
          'performance_based'::text,
          'location_based'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_assignment_rules_organization_id on public.assignment_rules using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_assignment_rules_is_active on public.assignment_rules using btree (is_active) TABLESPACE pg_default;

create index IF not exists idx_assignment_rules_is_default on public.assignment_rules using btree (is_default) TABLESPACE pg_default;

create index IF not exists idx_assignment_rules_assignment_method on public.assignment_rules using btree (assignment_method) TABLESPACE pg_default;

create index IF not exists idx_assignment_rules_project_id on public.assignment_rules using btree (project_id) TABLESPACE pg_default;
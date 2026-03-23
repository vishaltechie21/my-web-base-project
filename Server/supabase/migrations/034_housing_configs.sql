create table public.housing_configs (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  platform_name text not null,
  platform_url text not null,
  encryption_key text not null,
  profile_id text not null,
  organization_token text not null,
  rule_id uuid null,
  is_active boolean null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint housing_configs_pkey primary key (id),
  constraint housing_configs_organization_id_platform_name_key unique (organization_id, platform_name),
  constraint housing_configs_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint housing_configs_rule_id_fkey foreign KEY (rule_id) references assignment_rules (id) on delete set null,
  constraint housing_configs_platform_name_check check (
    (
      platform_name = any (array['Housing.com'::text, '99acres'::text])
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_housing_configs_org_id on public.housing_configs using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_housing_configs_platform_name on public.housing_configs using btree (platform_name) TABLESPACE pg_default;

create index IF not exists idx_housing_configs_rule_id on public.housing_configs using btree (rule_id) TABLESPACE pg_default;

create index IF not exists idx_housing_configs_is_active on public.housing_configs using btree (is_active) TABLESPACE pg_default;
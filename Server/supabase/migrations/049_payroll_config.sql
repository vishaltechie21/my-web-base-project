create table public.payroll_config (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  payroll_provider text not null,
  api_endpoint text not null,
  api_key text not null,
  api_secret text not null,
  sync_enabled boolean not null default false,
  last_sync_at timestamp with time zone null,
  sync_frequency text not null default 'monthly'::text,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint payroll_config_pkey primary key (id),
  constraint payroll_config_organization_id_key unique (organization_id),
  constraint payroll_config_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint payroll_config_sync_frequency_check check (
    (
      sync_frequency = any (
        array['daily'::text, 'weekly'::text, 'monthly'::text]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_payroll_config_organization_id on public.payroll_config using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_payroll_config_sync_enabled on public.payroll_config using btree (sync_enabled) TABLESPACE pg_default
where
  (sync_enabled = true);

create index IF not exists idx_payroll_config_payroll_provider on public.payroll_config using btree (payroll_provider) TABLESPACE pg_default;

create trigger trg_payroll_config_touch_updated_at BEFORE
update on payroll_config for EACH row
execute FUNCTION fn_touch_updated_at ();
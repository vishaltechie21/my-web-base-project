create table public.organization_tata_tele_config (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  smartflo_api_key text not null,
  smartflo_api_secret text not null,
  smartflo_account_id text not null,
  smartflo_phone_number text not null,
  is_active boolean null default true,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  calling_platform text null default 'tata_tele'::text,
  integration_key text null,
  login_id text null,
  constraint organization_tata_tele_config_pkey primary key (id),
  constraint organization_tata_tele_config_org_platform_key unique (organization_id, calling_platform),
  constraint organization_tata_tele_config_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint organization_tata_tele_config_calling_platform_check check (
    (
      calling_platform = any (array['tata_tele'::text, 'callerdesk'::text])
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_organization_tata_tele_config_org_id on public.organization_tata_tele_config using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_organization_tata_tele_config_is_active on public.organization_tata_tele_config using btree (is_active) TABLESPACE pg_default;

create index IF not exists idx_organization_tata_tele_config_phone on public.organization_tata_tele_config using btree (smartflo_phone_number) TABLESPACE pg_default;

create index IF not exists idx_organization_tata_tele_config_platform on public.organization_tata_tele_config using btree (calling_platform) TABLESPACE pg_default;
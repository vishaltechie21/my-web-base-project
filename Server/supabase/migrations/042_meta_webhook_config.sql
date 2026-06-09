create table if not exists public.meta_webhook_config (
  id uuid not null default gen_random_uuid (),
  organization_id uuid null,
  app_id text not null,
  app_secret text not null,
  page_id text not null,
  page_token text not null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  user_access_token text null,
  last_refreshed_at timestamp with time zone null default now(),
  whatsapp_phone_id text null,
  whatsapp_waba_id text null,
  whatsapp_access_token text null,
  constraint meta_webhook_config_pkey primary key (id),
  constraint meta_webhook_config_organization_id_key unique (organization_id),
  constraint meta_webhook_config_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_meta_webhook_config_org_id on public.meta_webhook_config using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_meta_webhook_config_page_id on public.meta_webhook_config using btree (page_id) TABLESPACE pg_default;

DROP TRIGGER IF EXISTS trg_meta_webhook_config_updated_at ON public.meta_webhook_config;
create trigger trg_meta_webhook_config_updated_at BEFORE
update on meta_webhook_config for EACH row
execute FUNCTION update_meta_webhook_config_updated_at ();
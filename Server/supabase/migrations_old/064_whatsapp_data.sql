create table public.whatsapp_data (
  id uuid not null default gen_random_uuid (),
  organization_id uuid null,
  phone_number text not null,
  is_chat_added boolean null default false,
  approved_template_name text null,
  template_status text null,
  last_message_sent_at timestamp with time zone null,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint whatsapp_data_pkey primary key (id),
  constraint whatsapp_data_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_whatsapp_data_org_id on public.whatsapp_data using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_whatsapp_data_phone on public.whatsapp_data using btree (phone_number) TABLESPACE pg_default;
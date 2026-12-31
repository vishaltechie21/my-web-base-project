create table public.whatsapp_workflows (
  id uuid not null default gen_random_uuid (),
  organization_id uuid null,
  name text not null,
  trigger_type text not null,
  is_active boolean null default true,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint whatsapp_workflows_pkey primary key (id),
  constraint whatsapp_workflows_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint whatsapp_workflows_trigger_type_check check (
    (
      trigger_type = any (
        array[
          'new_lead'::text,
          'direct_message'::text,
          'scheduler'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_whatsapp_workflows_org_id on public.whatsapp_workflows using btree (organization_id) TABLESPACE pg_default;
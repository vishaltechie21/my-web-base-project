create table public.notification (
  id serial not null,
  user_id uuid not null,
  title text not null,
  body text not null,
  type public.crm_notification_type not null,
  priority public.crm_notification_priority not null default 'normal'::crm_notification_priority,
  read boolean not null default false,
  read_at timestamp with time zone null,
  send_at timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  lead_id text null,
  organization_id uuid null,
  action_type text null,
  metadata jsonb null default '{}'::jsonb,
  channels text[] null default array['in_app'::text],
  sent_at timestamp with time zone null,
  delivery_status public.crm_notification_delivery_status not null default 'pending'::crm_notification_delivery_status,
  constraint notification_pkey primary key (id),
  constraint notification_lead_id_fkey foreign KEY (lead_id) references leads (id) on delete CASCADE,
  constraint notification_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint notification_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_notification_user_id on public.notification using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_notification_organization_id on public.notification using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_notification_lead_id on public.notification using btree (lead_id) TABLESPACE pg_default;

create index IF not exists idx_notification_type on public.notification using btree (type) TABLESPACE pg_default;

create index IF not exists idx_notification_read on public.notification using btree (read) TABLESPACE pg_default;

create index IF not exists idx_notification_created_at on public.notification using btree (created_at) TABLESPACE pg_default;

create index IF not exists idx_notification_priority on public.notification using btree (priority) TABLESPACE pg_default;

create index IF not exists idx_notification_delivery_status on public.notification using btree (delivery_status) TABLESPACE pg_default;
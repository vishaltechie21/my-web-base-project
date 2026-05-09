create table public.subscription_plans (
  id uuid not null default extensions.uuid_generate_v4 (),
  plan_name text not null,
  price numeric null default 0,
  max_active_listings integer not null,
  duration_days integer not null,
  status text not null default 'active'::text,
  features jsonb null default '[]'::jsonb,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint subscription_plans_pkey primary key (id),
  constraint subscription_plans_status_check check (
    (
      status = any (array['active'::text, 'inactive'::text])
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_subscription_plans_status on public.subscription_plans using btree (status) TABLESPACE pg_default;
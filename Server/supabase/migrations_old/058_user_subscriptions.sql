create table public.user_subscriptions (
  id uuid not null default extensions.uuid_generate_v4 (),
  user_id uuid not null,
  plan_id uuid null,
  status text not null default 'active'::text,
  start_date timestamp with time zone null default now(),
  end_date timestamp with time zone null,
  auto_renew boolean null default false,
  payment_status text null default 'completed'::text,
  payment_reference text null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint user_subscriptions_pkey primary key (id),
  constraint user_subscriptions_plan_id_fkey foreign KEY (plan_id) references subscription_plans (id),
  constraint user_subscriptions_status_check check (
    (
      status = any (
        array[
          'active'::text,
          'expired'::text,
          'cancelled'::text,
          'pending'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_user_subscriptions_user_id on public.user_subscriptions using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_subscriptions_status on public.user_subscriptions using btree (status) TABLESPACE pg_default;
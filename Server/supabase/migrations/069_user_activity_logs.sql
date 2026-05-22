create table public.user_activity_logs (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  session_id uuid references user_sessions(id) on delete set null,
  activity_type text not null,
  activity_name text not null,
  details jsonb default '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamp with time zone default now(),
  constraint user_activity_logs_pkey primary key (id)
);

create index IF not exists idx_user_activity_logs_user_id on public.user_activity_logs using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_activity_logs_session_id on public.user_activity_logs using btree (session_id) TABLESPACE pg_default;

create index IF not exists idx_user_activity_logs_created_at on public.user_activity_logs using btree (created_at) TABLESPACE pg_default;

create index IF not exists idx_user_activity_logs_activity_type on public.user_activity_logs using btree (activity_type) TABLESPACE pg_default;

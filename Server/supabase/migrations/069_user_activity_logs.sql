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

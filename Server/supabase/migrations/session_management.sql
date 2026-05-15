create table public.user_sessions (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  session_token text,
  ip_address text,
  browser text,
  device text,
  os text,
  location_city text,
  location_country text,
  is_active boolean default true,
  login_at timestamp with time zone default now(),
  logout_at timestamp with time zone,
  active_duration numeric,
  user_agent text,
  created_at timestamp with time zone default now(),
  constraint user_sessions_pkey primary key (id)
);
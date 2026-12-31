create table IF not exists public.user_sessions (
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
  last_activity_at timestamp with time zone default now(),
  created_at timestamp with time zone default now(),
  constraint user_sessions_pkey primary key (id)
);

create index IF not exists idx_user_sessions_user_id on public.user_sessions using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_sessions_session_token on public.user_sessions using btree (session_token) TABLESPACE pg_default;

create index IF not exists idx_user_sessions_is_active on public.user_sessions using btree (is_active) TABLESPACE pg_default;

create index IF not exists idx_user_sessions_login_at on public.user_sessions using btree (login_at) TABLESPACE pg_default;

create index IF not exists idx_user_sessions_last_activity on public.user_sessions using btree (last_activity_at, is_active) TABLESPACE pg_default;

create index IF not exists idx_user_sessions_created_at on public.user_sessions using btree (created_at) TABLESPACE pg_default;

-- Add comment for documentation
COMMENT ON COLUMN public.user_sessions.last_activity_at IS 'Timestamp of the last user activity (mouse move, click, etc.). Used for inactivity-based session expiration.';
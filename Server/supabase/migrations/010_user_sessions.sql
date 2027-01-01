-- 010_user_sessions.sql
-- Core: table user_sessions

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  session_token text,
  ip_address text,
  browser text,
  device text,
  os text,
  location_city text,
  location_country text,
  is_active boolean DEFAULT true,
  login_at timestamptz DEFAULT now(),
  logout_at timestamptz,
  active_duration numeric,
  user_agent text,
  last_activity_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  CONSTRAINT user_sessions_pkey PRIMARY KEY (id),
  CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON public.user_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_session_token ON public.user_sessions (session_token);
CREATE INDEX IF NOT EXISTS idx_user_sessions_is_active ON public.user_sessions (is_active);
CREATE INDEX IF NOT EXISTS idx_user_sessions_login_at ON public.user_sessions (login_at);
CREATE INDEX IF NOT EXISTS idx_user_sessions_last_activity ON public.user_sessions (last_activity_at, is_active);
CREATE INDEX IF NOT EXISTS idx_user_sessions_created_at ON public.user_sessions (created_at);

COMMENT ON COLUMN public.user_sessions.last_activity_at IS 'Timestamp of the last user activity (mouse move, click, etc.). Used for inactivity-based session expiration.';

COMMIT;

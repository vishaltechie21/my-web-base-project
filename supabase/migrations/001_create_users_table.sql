-- Maxpine CRM: users table aligned with hierarchy in README
-- NOTE: Uses Supabase auth.users for authentication identity; this table stores CRM profile, role and hierarchy.

-- 1) Role enum matching README
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'crm_role') THEN
    CREATE TYPE public.crm_role AS ENUM ('administrator', 'super_admin', 'sub_admin', 'user');
  END IF;
END $$;

-- 2) Status enum (optional)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'crm_user_status') THEN
    CREATE TYPE public.crm_user_status AS ENUM ('active', 'inactive', 'suspended');
  END IF;
END $$;

-- 3) users table (profiles)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  role public.crm_role NOT NULL DEFAULT 'user',
  permissions text[] DEFAULT ARRAY[]::text[],
  parent_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  status public.crm_user_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5) updated_at trigger
CREATE OR REPLACE FUNCTION public.fn_touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_touch_updated_at ON public.users;
CREATE TRIGGER trg_users_touch_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 6) Helpful indexes
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_parent_id ON public.users(parent_id);
CREATE INDEX IF NOT EXISTS idx_users_status ON public.users(status);

ALTER TABLE users ADD COLUMN IF NOT EXISTS temp_password TEXT;
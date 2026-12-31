-- Phase 1 (lean): Authorization foundation — additive only, no breaking changes.
-- users.role, users.permissions[], users.features[] remain authoritative (legacy_only).
-- Designations are fluid per-organization (no global seeds, no role→title mapping).

-- ---------------------------------------------------------------------------
-- Enums (minimal)
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.system_role AS ENUM ('administrator', 'organization', 'user');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.account_class AS ENUM ('internal', 'channel_partner', 'independent_agent');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- organizations (tenant root; id matches legacy org user id after data migration)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL,
  status public.crm_user_status NOT NULL DEFAULT 'active'::public.crm_user_status,
  settings jsonb NOT NULL DEFAULT '{"auth_mode":"legacy_only"}'::jsonb,
  organization_token text NULL,
  owner_user_id uuid NULL REFERENCES public.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organizations_slug_key UNIQUE (slug),
  CONSTRAINT organizations_organization_token_key UNIQUE (organization_token)
);

CREATE INDEX IF NOT EXISTS idx_organizations_status ON public.organizations USING btree (status);
CREATE INDEX IF NOT EXISTS idx_organizations_slug ON public.organizations USING btree (slug);

-- ---------------------------------------------------------------------------
-- designations — org-created job titles only (fluid; not security roles)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.designations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  description text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT designations_organization_slug_key UNIQUE (organization_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_designations_organization_id
  ON public.designations USING btree (organization_id);

-- ---------------------------------------------------------------------------
-- users — additive columns only
-- ---------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS system_role public.system_role NULL,
  ADD COLUMN IF NOT EXISTS account_class public.account_class NOT NULL DEFAULT 'internal'::public.account_class,
  ADD COLUMN IF NOT EXISTS designation_id uuid NULL REFERENCES public.designations (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manager_id uuid NULL REFERENCES public.users (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_system_role ON public.users USING btree (system_role);
CREATE INDEX IF NOT EXISTS idx_users_account_class ON public.users USING btree (account_class);
CREATE INDEX IF NOT EXISTS idx_users_designation_id ON public.users USING btree (designation_id);
CREATE INDEX IF NOT EXISTS idx_users_manager_id ON public.users USING btree (manager_id);

-- ---------------------------------------------------------------------------
-- reporting_closure (internal hierarchy via manager_id; partners excluded)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reporting_closure (
  organization_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  ancestor_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  descendant_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  depth integer NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, ancestor_id, descendant_id)
);

CREATE INDEX IF NOT EXISTS idx_reporting_closure_descendant
  ON public.reporting_closure (organization_id, descendant_id);

-- ---------------------------------------------------------------------------
-- migration_parity_reports
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.migration_parity_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  total_users integer NOT NULL DEFAULT 0,
  passed_users integer NOT NULL DEFAULT 0,
  failed_users integer NOT NULL DEFAULT 0,
  mismatches jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

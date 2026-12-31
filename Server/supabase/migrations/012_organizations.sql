-- 012_organizations.sql
-- Core: table organizations

BEGIN;

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid NOT NULL,
  name text NOT NULL,
  slug text NOT NULL,
  status public.crm_user_status NOT NULL DEFAULT 'active',
  settings jsonb NOT NULL DEFAULT '{"auth_mode": "legacy_only"}'::jsonb,
  organization_token text,
  owner_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organizations_pkey PRIMARY KEY (id),
  CONSTRAINT organizations_slug_key UNIQUE (slug),
  CONSTRAINT organizations_organization_token_key UNIQUE (organization_token),
  CONSTRAINT organizations_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_organizations_status ON public.organizations (status);
CREATE INDEX IF NOT EXISTS idx_organizations_slug ON public.organizations (slug);

COMMIT;

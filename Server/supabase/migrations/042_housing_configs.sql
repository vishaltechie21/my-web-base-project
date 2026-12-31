-- 042_housing_configs.sql
-- CRM: table housing_configs

BEGIN;

CREATE TABLE IF NOT EXISTS public.housing_configs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  platform_name text NOT NULL,
  platform_url text NOT NULL,
  encryption_key text NOT NULL,
  profile_id text NOT NULL,
  organization_token text NOT NULL,
  rule_id uuid,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT housing_configs_pkey PRIMARY KEY (id),
  CONSTRAINT housing_configs_organization_id_platform_name_key UNIQUE (organization_id, platform_name),
  CONSTRAINT housing_configs_platform_name_check CHECK (platform_name IN ('Housing.com', '99acres')),
  CONSTRAINT housing_configs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT housing_configs_rule_id_fkey FOREIGN KEY (rule_id) REFERENCES public.assignment_rules(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_housing_configs_org_id ON public.housing_configs (organization_id);
CREATE INDEX IF NOT EXISTS idx_housing_configs_platform_name ON public.housing_configs (platform_name);
CREATE INDEX IF NOT EXISTS idx_housing_configs_rule_id ON public.housing_configs (rule_id);
CREATE INDEX IF NOT EXISTS idx_housing_configs_is_active ON public.housing_configs (is_active);

COMMIT;

-- Housing.com / 99acres platform configuration storage
-- Stores credentials and routing info per organization
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- 1. Create housing_configs table
CREATE TABLE IF NOT EXISTS public.housing_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  platform_name text NOT NULL CHECK (platform_name IN ('Housing.com', '99acres')),
  platform_url text NOT NULL,
  encryption_key text NOT NULL,
  profile_id text NOT NULL,
  organization_token text NOT NULL,
  rule_id uuid REFERENCES public.assignment_rules(id) ON DELETE SET NULL,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, platform_name)
);

-- 2. Helpful indexes
CREATE INDEX IF NOT EXISTS idx_housing_configs_org_id ON public.housing_configs(organization_id);
CREATE INDEX IF NOT EXISTS idx_housing_configs_platform_name ON public.housing_configs(platform_name);
CREATE INDEX IF NOT EXISTS idx_housing_configs_rule_id ON public.housing_configs(rule_id);
CREATE INDEX IF NOT EXISTS idx_housing_configs_is_active ON public.housing_configs(is_active);

-- 3. Comments for documentation
COMMENT ON TABLE public.housing_configs IS 'Stores Housing.com / 99acres credentials and routing config per organization';
COMMENT ON COLUMN public.housing_configs.organization_id IS 'Organization that owns this platform configuration';
COMMENT ON COLUMN public.housing_configs.platform_name IS 'Platform identifier (Housing.com or 99acres)';
COMMENT ON COLUMN public.housing_configs.platform_url IS 'Lead source URL or path for this platform';
COMMENT ON COLUMN public.housing_configs.encryption_key IS 'Platform encryption/secret key used to sign requests';
COMMENT ON COLUMN public.housing_configs.profile_id IS 'Profile ID required by the platform API';
COMMENT ON COLUMN public.housing_configs.organization_token IS 'Organization token used for matching inbound data';
COMMENT ON COLUMN public.housing_configs.rule_id IS 'Assignment rule to auto-route leads from this platform';
COMMENT ON COLUMN public.housing_configs.is_active IS 'Whether this configuration is currently active';
COMMENT ON COLUMN public.housing_configs.created_at IS 'Timestamp when the configuration was created';
COMMENT ON COLUMN public.housing_configs.updated_at IS 'Timestamp when the configuration was last updated';
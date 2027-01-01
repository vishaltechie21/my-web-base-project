-- 046_organization_tata_tele_config.sql
-- CRM: table organization_tata_tele_config

BEGIN;

CREATE TABLE IF NOT EXISTS public.organization_tata_tele_config (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  smartflo_api_key text NOT NULL,
  smartflo_api_secret text NOT NULL,
  smartflo_account_id text NOT NULL,
  smartflo_phone_number text NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  calling_platform text DEFAULT 'tata_tele',
  integration_key text,
  login_id text,
  CONSTRAINT organization_tata_tele_config_pkey PRIMARY KEY (id),
  CONSTRAINT organization_tata_tele_config_org_platform_key UNIQUE (organization_id, calling_platform),
  CONSTRAINT organization_tata_tele_config_calling_platform_check CHECK (calling_platform IN ('tata_tele', 'callerdesk')),
  CONSTRAINT organization_tata_tele_config_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_organization_tata_tele_config_org_id ON public.organization_tata_tele_config (organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_tata_tele_config_is_active ON public.organization_tata_tele_config (is_active);
CREATE INDEX IF NOT EXISTS idx_organization_tata_tele_config_phone ON public.organization_tata_tele_config (smartflo_phone_number);
CREATE INDEX IF NOT EXISTS idx_organization_tata_tele_config_platform ON public.organization_tata_tele_config (calling_platform);

COMMIT;

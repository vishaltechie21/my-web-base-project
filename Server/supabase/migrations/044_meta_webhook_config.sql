-- 044_meta_webhook_config.sql
-- CRM: table meta_webhook_config

BEGIN;

CREATE TABLE IF NOT EXISTS public.meta_webhook_config (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid,
  app_id text NOT NULL,
  app_secret text NOT NULL,
  page_id text NOT NULL,
  page_token text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  user_access_token text,
  last_refreshed_at timestamptz DEFAULT now(),
  whatsapp_phone_id text,
  whatsapp_waba_id text,
  whatsapp_access_token text,
  assignment_rule uuid,
  CONSTRAINT meta_webhook_config_pkey PRIMARY KEY (id),
  CONSTRAINT meta_webhook_config_organization_id_key UNIQUE (organization_id),
  CONSTRAINT meta_webhook_config_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_meta_webhook_config_org_id ON public.meta_webhook_config (organization_id);
CREATE INDEX IF NOT EXISTS idx_meta_webhook_config_page_id ON public.meta_webhook_config (page_id);

CREATE OR REPLACE TRIGGER trg_meta_webhook_config_updated_at BEFORE UPDATE ON public.meta_webhook_config
  FOR EACH ROW EXECUTE FUNCTION public.update_meta_webhook_config_updated_at();

COMMIT;

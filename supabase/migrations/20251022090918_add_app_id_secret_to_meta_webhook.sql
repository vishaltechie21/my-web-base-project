-- Add app_id and app_secret to meta_webhook_config table
-- This migration adds app_id and app_secret columns to support multiple Meta Ads accounts per organization.
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

ALTER TABLE public.meta_webhook_config
ADD COLUMN IF NOT EXISTS app_id text,
ADD COLUMN IF NOT EXISTS app_secret text;

-- Add helpful comments
COMMENT ON COLUMN public.meta_webhook_config.app_id IS 'Meta Ads App ID for the organization';
COMMENT ON COLUMN public.meta_webhook_config.app_secret IS 'Meta Ads App Secret for the organization';

-- Update table comment
COMMENT ON TABLE public.meta_webhook_config IS 'Meta Ads webhook configuration per organization (app_id, app_secret, page_id, page_token)';

-- Verify the columns are added
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'meta_webhook_config'
      AND column_name IN ('app_id', 'app_secret')
  ) THEN
    RAISE EXCEPTION 'Failed to add app_id and app_secret columns to meta_webhook_config table.';
  END IF;

  RAISE NOTICE 'Successfully added app_id and app_secret columns to meta_webhook_config table.';
END $$;

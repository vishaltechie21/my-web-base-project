-- Remove app_id and app_secret columns from meta_webhook_config table
-- Only keep page_id and page_token as these are the only fields needed for Graph API
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Drop the app_id and app_secret columns
ALTER TABLE meta_webhook_config 
DROP COLUMN IF EXISTS app_id,
DROP COLUMN IF EXISTS app_secret;

-- Update the table comment to reflect the simplified structure
COMMENT ON TABLE meta_webhook_config IS 'Meta Ads webhook configuration per organization - simplified with only page_id and page_token';

-- Add helpful comments for the remaining columns
COMMENT ON COLUMN meta_webhook_config.organization_id IS 'Reference to the organization that owns this config';
COMMENT ON COLUMN meta_webhook_config.page_id IS 'Facebook Page ID for Graph API calls';
COMMENT ON COLUMN meta_webhook_config.page_token IS 'Facebook Page Access Token for Graph API calls';

-- Verify the table structure
DO $$
BEGIN
  -- Check that only the required columns exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'meta_webhook_config' 
    AND column_name IN ('id', 'organization_id', 'page_id', 'page_token', 'created_at', 'updated_at')
  ) THEN
    RAISE EXCEPTION 'Required columns missing from meta_webhook_config table';
  END IF;

  -- Check that app_id and app_secret columns are removed
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'meta_webhook_config' 
    AND column_name IN ('app_id', 'app_secret')
  ) THEN
    RAISE EXCEPTION 'app_id and app_secret columns still exist in meta_webhook_config table';
  END IF;

  RAISE NOTICE 'Successfully removed app_id and app_secret columns from meta_webhook_config table. Only page_id and page_token remain.';
END $$;

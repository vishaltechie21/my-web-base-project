-- Remove extra columns from meta_webhook_config table
-- Keep only the 4 core fields: app_id, app_secret, page_id, page_token
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Drop the extra columns that are not needed
ALTER TABLE meta_webhook_config 
DROP COLUMN IF EXISTS business_manager_id,
DROP COLUMN IF EXISTS leadgen_form_id,
DROP COLUMN IF EXISTS account_name,
DROP COLUMN IF EXISTS description,
DROP COLUMN IF EXISTS webhook_url,
DROP COLUMN IF EXISTS verify_token,
DROP COLUMN IF EXISTS is_active;

-- Update the table comment to reflect the simplified structure
COMMENT ON TABLE meta_webhook_config IS 'Meta Ads webhook configuration per organization - simplified with only core fields';

-- Add helpful comments for the remaining columns
COMMENT ON COLUMN meta_webhook_config.organization_id IS 'Reference to the organization that owns this config';
COMMENT ON COLUMN meta_webhook_config.app_id IS 'Meta App ID for API access';
COMMENT ON COLUMN meta_webhook_config.app_secret IS 'Meta App Secret for API access';
COMMENT ON COLUMN meta_webhook_config.page_id IS 'Facebook Page ID';
COMMENT ON COLUMN meta_webhook_config.page_token IS 'Facebook Page Access Token';

-- Verify the table structure
DO $$
BEGIN
  -- Check that only the required columns exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'meta_webhook_config' 
    AND column_name IN ('id', 'organization_id', 'app_id', 'app_secret', 'page_id', 'page_token', 'created_at', 'updated_at')
  ) THEN
    RAISE EXCEPTION 'Required columns missing from meta_webhook_config table';
  END IF;

  -- Check that extra columns are removed
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'meta_webhook_config' 
    AND column_name IN ('business_manager_id', 'leadgen_form_id', 'account_name', 'description', 'webhook_url', 'verify_token', 'is_active')
  ) THEN
    RAISE EXCEPTION 'Extra columns still exist in meta_webhook_config table';
  END IF;

  RAISE NOTICE 'Successfully removed extra columns from meta_webhook_config table. Only core fields remain.';
END $$;

-- Add platform column to meta_webhook_config table
-- This allows tracking which platform (Facebook/Instagram) each config is for
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Add platform column
ALTER TABLE meta_webhook_config
ADD COLUMN IF NOT EXISTS platform text DEFAULT 'facebook';

-- Add constraint to ensure platform is valid
ALTER TABLE meta_webhook_config 
ADD CONSTRAINT check_platform 
CHECK (platform IN ('facebook', 'instagram'));

-- Add comment
COMMENT ON COLUMN meta_webhook_config.platform IS 'Platform: facebook or instagram';


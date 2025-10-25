-- Remove UNIQUE constraint from meta_webhook_config table
-- This allows organizations to have multiple Meta webhook configurations

-- Drop the unique constraint on organization_id
ALTER TABLE meta_webhook_config DROP CONSTRAINT IF EXISTS meta_webhook_config_organization_id_key;

-- Add a comment explaining the change
COMMENT ON TABLE meta_webhook_config IS 'Meta Ads webhook configuration - organizations can have multiple configurations';

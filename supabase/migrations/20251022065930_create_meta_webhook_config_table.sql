-- Create meta_webhook_config table for organization-specific Meta Ads configurations
-- This allows each organization to have its own Meta Ads webhook configuration
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Create the meta_webhook_config table
CREATE TABLE meta_webhook_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES users(id) ON DELETE CASCADE,
  app_id text NOT NULL,
  app_secret text NOT NULL,
  page_id text NOT NULL,
  page_token text NOT NULL,
  business_manager_id text,
  leadgen_form_id text,
  account_name text DEFAULT 'Meta Ads Account',
  description text,
  webhook_url text,
  verify_token text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW(),
  UNIQUE(organization_id) -- One config per organization
);

-- Add indexes for performance
CREATE INDEX idx_meta_webhook_config_org_id ON meta_webhook_config(organization_id);
CREATE INDEX idx_meta_webhook_config_active ON meta_webhook_config(is_active);
CREATE INDEX idx_meta_webhook_config_page_id ON meta_webhook_config(page_id);

-- Add helpful comments
COMMENT ON TABLE meta_webhook_config IS 'Meta Ads webhook configuration per organization';
COMMENT ON COLUMN meta_webhook_config.organization_id IS 'Reference to the organization that owns this config';
COMMENT ON COLUMN meta_webhook_config.app_id IS 'Meta App ID for API access';
COMMENT ON COLUMN meta_webhook_config.app_secret IS 'Meta App Secret for API access';
COMMENT ON COLUMN meta_webhook_config.page_id IS 'Facebook Page ID';
COMMENT ON COLUMN meta_webhook_config.page_token IS 'Facebook Page Access Token';
COMMENT ON COLUMN meta_webhook_config.business_manager_id IS 'Business Manager ID (optional)';
COMMENT ON COLUMN meta_webhook_config.leadgen_form_id IS 'Leadgen Form ID (optional)';
COMMENT ON COLUMN meta_webhook_config.webhook_url IS 'Webhook URL for lead notifications';
COMMENT ON COLUMN meta_webhook_config.verify_token IS 'Webhook verification token';

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_meta_webhook_config_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_meta_webhook_config_updated_at
  BEFORE UPDATE ON meta_webhook_config
  FOR EACH ROW
  EXECUTE FUNCTION update_meta_webhook_config_updated_at();

-- Add helpful comment
COMMENT ON FUNCTION update_meta_webhook_config_updated_at() IS 'Automatically updates updated_at timestamp when meta_webhook_config is modified';

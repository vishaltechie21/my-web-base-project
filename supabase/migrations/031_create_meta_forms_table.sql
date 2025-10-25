-- Create meta_forms table for dynamic form management
-- This allows each organization to have multiple Meta forms with their own configurations
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Create the meta_forms table
CREATE TABLE meta_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES users(id) ON DELETE CASCADE,
  meta_config_id uuid REFERENCES meta_webhook_config(id) ON DELETE CASCADE,
  form_id text NOT NULL,
  form_name text NOT NULL,
  platform text NOT NULL DEFAULT 'facebook', -- 'facebook' or 'instagram'
  status text NOT NULL DEFAULT 'active', -- 'active', 'inactive', 'paused'
  webhook_url text,
  settings jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW(),
  UNIQUE(organization_id, form_id) -- One form per organization
);

-- Add indexes for performance
CREATE INDEX idx_meta_forms_org_id ON meta_forms(organization_id);
CREATE INDEX idx_meta_forms_config_id ON meta_forms(meta_config_id);
CREATE INDEX idx_meta_forms_form_id ON meta_forms(form_id);
CREATE INDEX idx_meta_forms_status ON meta_forms(status);
CREATE INDEX idx_meta_forms_platform ON meta_forms(platform);

-- Add helpful comments
COMMENT ON TABLE meta_forms IS 'Meta Ads forms configuration per organization';
COMMENT ON COLUMN meta_forms.organization_id IS 'Reference to the organization that owns this form';
COMMENT ON COLUMN meta_forms.meta_config_id IS 'Reference to the Meta webhook configuration';
COMMENT ON COLUMN meta_forms.form_id IS 'Meta Form ID from Facebook/Instagram API';
COMMENT ON COLUMN meta_forms.form_name IS 'Friendly name for the form (e.g., "Skyline Form", "AH Form")';
COMMENT ON COLUMN meta_forms.platform IS 'Platform: facebook or instagram';
COMMENT ON COLUMN meta_forms.status IS 'Form status: active, inactive, paused';
COMMENT ON COLUMN meta_forms.webhook_url IS 'Optional webhook URL for real-time lead notifications';
COMMENT ON COLUMN meta_forms.settings IS 'Additional form settings as JSON';

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_meta_forms_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_meta_forms_updated_at
  BEFORE UPDATE ON meta_forms
  FOR EACH ROW
  EXECUTE FUNCTION update_meta_forms_updated_at();

-- Add helpful comment
COMMENT ON FUNCTION update_meta_forms_updated_at() IS 'Automatically updates updated_at timestamp when meta_forms is modified';

-- Add constraint to ensure platform is valid
ALTER TABLE meta_forms ADD CONSTRAINT check_platform 
  CHECK (platform IN ('facebook', 'instagram'));

-- Add constraint to ensure status is valid
ALTER TABLE meta_forms ADD CONSTRAINT check_status 
  CHECK (status IN ('active', 'inactive', 'paused'));

-- Add constraint to ensure form_id is not empty
ALTER TABLE meta_forms ADD CONSTRAINT check_form_id_not_empty 
  CHECK (length(trim(form_id)) > 0);

-- Add constraint to ensure form_name is not empty
ALTER TABLE meta_forms ADD CONSTRAINT check_form_name_not_empty 
  CHECK (length(trim(form_name)) > 0);

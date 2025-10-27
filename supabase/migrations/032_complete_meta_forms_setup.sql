-- Complete Meta Forms Setup Migration
-- This migration sets up Meta forms tracking and adds form_name to leads table
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

begin;

-- ============================================================================
-- PART 1: Create meta_forms table for dynamic form management
-- ============================================================================

CREATE TABLE meta_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES users(id) ON DELETE CASCADE,
  meta_config_id uuid REFERENCES meta_webhook_config(id) ON DELETE CASCADE,
  form_id text NOT NULL, -- leadgen_id
  form_name text NOT NULL,
  status text NOT NULL DEFAULT 'active', -- 'active', 'inactive', 'paused'
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW(),
  UNIQUE(organization_id, form_id) -- One form per organization
);

-- Add indexes for performance
CREATE INDEX idx_meta_forms_org_id ON meta_forms(organization_id);
CREATE INDEX idx_meta_forms_config_id ON meta_forms(meta_config_id);
CREATE INDEX idx_meta_forms_form_id ON meta_forms(form_id);
CREATE INDEX idx_meta_forms_status ON meta_forms(status);

-- Add constraints
ALTER TABLE meta_forms ADD CONSTRAINT check_status 
  CHECK (status IN ('active', 'inactive', 'paused'));

ALTER TABLE meta_forms ADD CONSTRAINT check_form_id_not_empty 
  CHECK (length(trim(form_id)) > 0);

ALTER TABLE meta_forms ADD CONSTRAINT check_form_name_not_empty 
  CHECK (length(trim(form_name)) > 0);

-- Add helpful comments
COMMENT ON TABLE meta_forms IS 'Meta Ads forms configuration per organization';
COMMENT ON COLUMN meta_forms.organization_id IS 'Reference to the organization that owns this form';
COMMENT ON COLUMN meta_forms.meta_config_id IS 'Reference to the Meta webhook configuration';
COMMENT ON COLUMN meta_forms.form_id IS 'Meta Form ID (leadgen ID) from Facebook/Instagram API';
COMMENT ON COLUMN meta_forms.form_name IS 'Friendly name for the form (e.g., "Skyline Form", "AH Form")';
COMMENT ON COLUMN meta_forms.status IS 'Form status: active, inactive, paused';




-- Add form_name column to leads table for Meta leads tracking
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS form_name text;

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS leads_form_name_idx ON public.leads(form_name);



commit;


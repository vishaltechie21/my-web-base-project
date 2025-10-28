-- Add platform column to meta_webhook_config and meta_forms tables
-- This allows tracking which platform (Facebook/Instagram) each config/form is for
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- ============================================================================
-- PART 1: Add platform column to meta_webhook_config table
-- ============================================================================

-- Add platform column
ALTER TABLE meta_webhook_config
ADD COLUMN IF NOT EXISTS platform text DEFAULT 'facebook';

-- Add constraint to ensure platform is valid (only if it doesn't exist)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meta_webhook_config_check_platform') THEN
    ALTER TABLE meta_webhook_config 
    ADD CONSTRAINT meta_webhook_config_check_platform 
    CHECK (platform IN ('facebook', 'instagram'));
  END IF;
END $$;

-- Add comment
COMMENT ON COLUMN meta_webhook_config.platform IS 'Platform: facebook or instagram';

-- ============================================================================
-- PART 2: Add platform column to meta_forms table (CRITICAL FOR DYNAMIC FORMS)
-- ============================================================================

-- Add platform column to meta_forms
ALTER TABLE meta_forms
ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'facebook';

-- Add constraint to ensure platform is valid (only if it doesn't exist)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meta_forms_check_platform') THEN
    ALTER TABLE meta_forms 
    ADD CONSTRAINT meta_forms_check_platform 
    CHECK (platform IN ('facebook', 'instagram'));
  END IF;
END $$;

-- Add index for performance
CREATE INDEX IF NOT EXISTS idx_meta_forms_platform ON meta_forms(platform);

-- Add comment
COMMENT ON COLUMN meta_forms.platform IS 'Platform: facebook or instagram';

-- ============================================================================
-- PART 3: Update unique constraint to allow same form on different platforms
-- ============================================================================

-- Drop old constraint (organization_id, form_id)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meta_forms_organization_id_form_id_key') THEN
    ALTER TABLE meta_forms DROP CONSTRAINT meta_forms_organization_id_form_id_key;
  END IF;
END $$;

-- Add new constraint (organization_id, form_id, platform)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meta_forms_org_form_platform_unique') THEN
    ALTER TABLE meta_forms ADD CONSTRAINT meta_forms_org_form_platform_unique 
    UNIQUE (organization_id, form_id, platform);
  END IF;
END $$;

-- Add helpful comment
COMMENT ON CONSTRAINT meta_forms_org_form_platform_unique ON meta_forms 
IS 'Allows same form on different platforms (Facebook + Instagram)';


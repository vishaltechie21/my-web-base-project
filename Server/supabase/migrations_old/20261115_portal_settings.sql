-- Migration: 20261115_portal_settings.sql
-- Description: Schema for HRMS Employee Portal & Self-Service, Policy Acknowledgements, and Audit / Timeline Trail.
-- Note: Provide file only; do not run directly.

-- 1. Portal Settings Table
CREATE TABLE IF NOT EXISTS portal_settings (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pk_portal_settings PRIMARY KEY (organization_id, key)
);

CREATE INDEX IF NOT EXISTS idx_portal_settings_org_id ON portal_settings(organization_id);

-- 2. Portal Settings Audit Trail (Supports both portal_settings_audit and timeline_events)
CREATE TABLE IF NOT EXISTS portal_settings_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  setting_key TEXT NOT NULL,
  old_value JSONB,
  new_value JSONB,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_settings_audit_org ON portal_settings_audit(organization_id, changed_at DESC);

-- Backward-compatibility view / alias for portal_settings_audit_logs
CREATE OR REPLACE VIEW portal_settings_audit_logs AS
  SELECT 
    id,
    organization_id,
    setting_key AS key,
    old_value AS previous_value,
    new_value,
    changed_by,
    changed_at AS created_at
  FROM portal_settings_audit;

-- 3. Policy Acknowledgements Table
-- Dedicated table for tracking digital sign-offs of mandatory and compliance policies
CREATE TABLE IF NOT EXISTS policy_acknowledgements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  policy_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb,
  CONSTRAINT uq_policy_acknowledgement UNIQUE (policy_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_policy_ack_org_user ON policy_acknowledgements(organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_policy_ack_policy ON policy_acknowledgements(policy_id);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE portal_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_settings_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE policy_acknowledgements ENABLE ROW LEVEL SECURITY;

-- RLS Policies for portal_settings
CREATE POLICY "Allow members to read organization portal settings"
  ON portal_settings
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM users WHERE id = auth.uid()
    )
  );

CREATE POLICY "Allow admins and HR to write portal settings"
  ON portal_settings
  FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM users 
      WHERE id = auth.uid() 
      AND role IN ('administrator', 'organization', 'hr')
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM users 
      WHERE id = auth.uid() 
      AND role IN ('administrator', 'organization', 'hr')
    )
  );

-- RLS Policies for portal_settings_audit
CREATE POLICY "Allow admins and HR to view portal settings audit"
  ON portal_settings_audit
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM users 
      WHERE id = auth.uid() 
      AND role IN ('administrator', 'organization', 'hr')
    )
  );

CREATE POLICY "Allow system / admins to insert portal settings audit"
  ON portal_settings_audit
  FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM users WHERE id = auth.uid()
    )
  );

-- RLS Policies for policy_acknowledgements
CREATE POLICY "Allow employees to view their own acknowledgements"
  ON policy_acknowledgements
  FOR SELECT
  USING (
    user_id = auth.uid() OR
    organization_id IN (
      SELECT organization_id FROM users 
      WHERE id = auth.uid() 
      AND role IN ('administrator', 'organization', 'hr')
    )
  );

CREATE POLICY "Allow employees to insert their own acknowledgement"
  ON policy_acknowledgements
  FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
  );

-- Comments
COMMENT ON TABLE portal_settings IS 'Configuration store for HRMS Employee Portal & Self-Service';
COMMENT ON TABLE portal_settings_audit IS 'Audit trail recording all portal setup changes by admins and HR';
COMMENT ON TABLE policy_acknowledgements IS 'Records digital signatures and policy acknowledgements per employee';

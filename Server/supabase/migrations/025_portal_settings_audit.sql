-- 025_portal_settings_audit.sql
-- Core: table portal_settings_audit

BEGIN;

CREATE TABLE IF NOT EXISTS public.portal_settings_audit (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  setting_key text NOT NULL,
  old_value jsonb,
  new_value jsonb,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portal_settings_audit_pkey PRIMARY KEY (id),
  CONSTRAINT portal_settings_audit_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE,
  CONSTRAINT portal_settings_audit_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_portal_settings_audit_org ON public.portal_settings_audit (organization_id, changed_at DESC);

ALTER TABLE public.portal_settings_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow admins and HR to view portal settings audit" ON public.portal_settings_audit;
CREATE POLICY "Allow admins and HR to view portal settings audit" ON public.portal_settings_audit FOR SELECT
  USING (organization_id IN ( SELECT users.organization_id FROM public.users WHERE ((users.id = auth.uid()) AND (users.role = ANY (ARRAY['administrator'::public.crm_role, 'organization'::public.crm_role, 'hr'::public.crm_role])))));

DROP POLICY IF EXISTS "Allow system / admins to insert portal settings audit" ON public.portal_settings_audit;
CREATE POLICY "Allow system / admins to insert portal settings audit" ON public.portal_settings_audit FOR INSERT
  WITH CHECK (organization_id IN ( SELECT users.organization_id FROM public.users WHERE (users.id = auth.uid())));

COMMENT ON TABLE public.portal_settings_audit IS 'Audit trail recording all portal setup changes by admins and HR';

CREATE OR REPLACE VIEW public.portal_settings_audit_logs AS
  SELECT 
    id,
    organization_id,
    setting_key AS key,
    old_value AS previous_value,
    new_value,
    changed_by,
    changed_at AS created_at
  FROM public.portal_settings_audit;

COMMIT;

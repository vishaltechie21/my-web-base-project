-- 024_portal_settings.sql
-- Core: table portal_settings

BEGIN;

CREATE TABLE IF NOT EXISTS public.portal_settings (
  organization_id uuid NOT NULL,
  key text NOT NULL,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_portal_settings PRIMARY KEY (organization_id, key),
  CONSTRAINT portal_settings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE,
  CONSTRAINT portal_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_portal_settings_org_id ON public.portal_settings (organization_id);

ALTER TABLE public.portal_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow admins and HR to write portal settings" ON public.portal_settings;
CREATE POLICY "Allow admins and HR to write portal settings" ON public.portal_settings FOR ALL
  USING (organization_id IN ( SELECT users.organization_id FROM public.users WHERE ((users.id = auth.uid()) AND (users.role = ANY (ARRAY['administrator'::public.crm_role, 'organization'::public.crm_role, 'hr'::public.crm_role])))))
  WITH CHECK (organization_id IN ( SELECT users.organization_id FROM public.users WHERE ((users.id = auth.uid()) AND (users.role = ANY (ARRAY['administrator'::public.crm_role, 'organization'::public.crm_role, 'hr'::public.crm_role])))));

DROP POLICY IF EXISTS "Allow members to read organization portal settings" ON public.portal_settings;
CREATE POLICY "Allow members to read organization portal settings" ON public.portal_settings FOR SELECT
  USING (organization_id IN ( SELECT users.organization_id FROM public.users WHERE (users.id = auth.uid())));

COMMENT ON TABLE public.portal_settings IS 'Configuration store for HRMS Employee Portal & Self-Service';

COMMIT;

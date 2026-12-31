-- 102_hrms_asset_activities.sql
-- HRMS: table hrms_asset_activities

BEGIN;

CREATE TABLE IF NOT EXISTS public.hrms_asset_activities (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  record_type text NOT NULL,
  asset_id uuid,
  employee_id uuid,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  priority text,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  occurred_on timestamptz NOT NULL DEFAULT now(),
  due_on date,
  notes text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  handled_by uuid,
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hrms_asset_activities_pkey PRIMARY KEY (id),
  CONSTRAINT hrms_asset_activities_record_type_check CHECK (record_type IN ('request', 'maintenance', 'audit', 'history')),
  CONSTRAINT hrms_asset_activities_priority_check CHECK (priority IS NULL OR priority IN ('low', 'medium', 'high', 'urgent')),
  CONSTRAINT hrms_asset_activities_amount_check CHECK (amount >= 0),
  CONSTRAINT hrms_asset_activities_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hrms_asset_activities_asset_id_fkey FOREIGN KEY (asset_id) REFERENCES public.hrms_assets(id) ON DELETE SET NULL,
  CONSTRAINT hrms_asset_activities_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT hrms_asset_activities_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT hrms_asset_activities_handled_by_fkey FOREIGN KEY (handled_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hrms_asset_activities_org_type ON public.hrms_asset_activities (organization_id, record_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hrms_asset_activities_asset ON public.hrms_asset_activities (asset_id, created_at DESC)
  WHERE asset_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hrms_asset_activities_emp ON public.hrms_asset_activities (organization_id, employee_id, record_type)
  WHERE employee_id IS NOT NULL;

ALTER TABLE public.hrms_asset_activities ENABLE ROW LEVEL SECURITY;

COMMIT;

-- 110_acc_cost_centers.sql
-- Accounts: table acc_cost_centers

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_cost_centers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  code text,
  cost_center_type text NOT NULL DEFAULT 'general',
  source_ref_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_cost_centers_pkey PRIMARY KEY (id),
  CONSTRAINT acc_cost_centers_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT acc_cost_centers_cost_center_type_check CHECK (cost_center_type IN ('project', 'hms_department', 'hrms_department', 'branch', 'general')),
  CONSTRAINT acc_cost_centers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_acc_cost_centers_org_type ON public.acc_cost_centers (organization_id, cost_center_type)
  WHERE is_active = true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_acc_cost_centers_source_ref ON public.acc_cost_centers (organization_id, cost_center_type, source_ref_id)
  WHERE source_ref_id IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_acc_cost_centers_touch_updated_at BEFORE UPDATE ON public.acc_cost_centers
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.acc_cost_centers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_cost_centers_org_policy" ON public.acc_cost_centers;
CREATE POLICY "acc_cost_centers_org_policy" ON public.acc_cost_centers FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMENT ON TABLE public.acc_cost_centers IS 'Cost centers linked to CRM projects, Hospital departments, HRMS departments, or branches.';

COMMIT;

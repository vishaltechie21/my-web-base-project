-- 117_hms_departments.sql
-- Hospital: table hms_departments

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_departments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  code text,
  description text,
  phone text,
  location text,
  head_doctor_id uuid,
  consultation_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_departments_pkey PRIMARY KEY (id),
  CONSTRAINT hms_departments_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_departments_fee_check CHECK (consultation_fee >= 0),
  CONSTRAINT hms_departments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_departments_head_doctor_id_fkey FOREIGN KEY (head_doctor_id) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_departments_org_active ON public.hms_departments (organization_id, is_active)
  WHERE is_active = true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_departments_org_code ON public.hms_departments (organization_id, code)
  WHERE code IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_hms_departments_touch_updated_at BEFORE UPDATE ON public.hms_departments
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_departments_org_policy" ON public.hms_departments;
CREATE POLICY "hms_departments_org_policy" ON public.hms_departments FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

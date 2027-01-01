-- 141_hms_wards.sql
-- Hospital: table hms_wards

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_wards (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  code text,
  -- Kept as a constrained text rather than an enum: hospitals add ward types
  -- (day-care, isolation) far more often than a migration is convenient.
  ward_type text NOT NULL DEFAULT 'general',
  floor text,
  department_id uuid,
  nurse_station_phone text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_wards_pkey PRIMARY KEY (id),
  CONSTRAINT hms_wards_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_wards_type_check CHECK (ward_type IN (
    'general', 'semi_private', 'private', 'deluxe', 'icu', 'nicu', 'picu', 'hdu', 'isolation',
    'day_care', 'maternity'
  )),
  CONSTRAINT hms_wards_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_wards_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.hms_departments(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_wards_org_active ON public.hms_wards (organization_id, is_active)
  WHERE is_active = true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_wards_org_code ON public.hms_wards (organization_id, code)
  WHERE code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_wards_org_department ON public.hms_wards (organization_id, department_id)
  WHERE department_id IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_hms_wards_touch_updated_at BEFORE UPDATE ON public.hms_wards
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_wards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_wards_org_policy" ON public.hms_wards;
CREATE POLICY "hms_wards_org_policy" ON public.hms_wards FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.hms_wards FROM anon;
GRANT ALL ON public.hms_wards TO service_role;

COMMIT;

-- 128_hms_lab_tests.sql
-- Hospital: table hms_lab_tests

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_lab_tests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  code text,
  category text,
  sample_type text,
  description text,
  price numeric(12,2) NOT NULL DEFAULT 0.00,
  turnaround_hours integer NOT NULL DEFAULT 24,
  reference_range text,
  unit text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  parameters jsonb NOT NULL DEFAULT '[]'::jsonb,
  method text,
  -- Filled for a package: the tests it is made of, in report order.
  package_test_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  -- Added from the ready list. It cannot be ordered until someone checks it.
  needs_review boolean NOT NULL DEFAULT false,
  CONSTRAINT hms_lab_tests_pkey PRIMARY KEY (id),
  CONSTRAINT hms_lab_tests_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_lab_tests_price_check CHECK (price >= 0),
  CONSTRAINT hms_lab_tests_tat_check CHECK (turnaround_hours > 0),
  CONSTRAINT hms_lab_tests_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_tests_org_active ON public.hms_lab_tests (organization_id, is_active)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hms_lab_tests_org_category ON public.hms_lab_tests (organization_id, category);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_lab_tests_org_code ON public.hms_lab_tests (organization_id, code)
  WHERE code IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_hms_lab_tests_touch_updated_at BEFORE UPDATE ON public.hms_lab_tests
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_lab_tests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_lab_tests_org_policy" ON public.hms_lab_tests;
CREATE POLICY "hms_lab_tests_org_policy" ON public.hms_lab_tests FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

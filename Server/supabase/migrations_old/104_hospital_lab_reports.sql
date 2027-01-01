-- 104: lab tests with many values, packages, a bill with every order, approval
-- by the pathologist and revised reports.
-- Safe to run more than once. Run after 097 and 103.
--
-- A test's values and their ranges live in one JSON column, and so do the
-- results of one ordered test: each is always read and saved whole, so a report
-- needs no extra tables or joins. A result keeps its own copy of the unit and
-- range, so changing a test later never changes an old report.
--
-- Tables, columns and indexes only: every rule is in the API
-- (Server/src/services/hospitalLabService.ts).

-- ---------------------------------------------------------------------------
-- 1. Tests: values, packages, and "has a pathologist checked the ranges?"
--
--    parameters = [{ id, name, code?, section?, type: number|text|choice, unit?,
--                    decimals?, method?, formula?, choices?, normal?,
--                    ranges: [{ sex?, age_unit?, age_from?, age_to?, low?, high?,
--                               critical_low?, critical_high?, text? }] }]
-- ---------------------------------------------------------------------------
ALTER TABLE public.hms_lab_tests
  ADD COLUMN IF NOT EXISTS parameters jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS method text NULL,
  -- Filled for a package: the tests it is made of, in report order.
  ADD COLUMN IF NOT EXISTS package_test_ids uuid[] NOT NULL DEFAULT '{}',
  -- Added from the ready list. It cannot be ordered until someone checks it.
  ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- 2. Orders and results
--
--    results = [{ id, name, section?, value, unit?, range?, method?,
--                 flag?: L|H|LL|HH|A }]
--
--    status 'completed' means approved: the report is locked.
-- ---------------------------------------------------------------------------
ALTER TABLE public.hms_lab_orders
  -- Every result is in and the pathologist can look at it.
  ADD COLUMN IF NOT EXISTS results_ready_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS report_version integer NOT NULL DEFAULT 0,
  -- Why an approved report was reopened; moves to the next version.
  ADD COLUMN IF NOT EXISTS revision_reason text NULL,
  ADD COLUMN IF NOT EXISTS cancelled_reason text NULL,
  -- What the QR code on the report opens. Unguessable, and shows no results.
  ADD COLUMN IF NOT EXISTS report_token uuid NOT NULL DEFAULT gen_random_uuid(),
  -- Made by the browser once per order, so a retry returns the same order.
  ADD COLUMN IF NOT EXISTS client_ref uuid NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_lab_orders_token ON public.hms_lab_orders (report_token);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_lab_orders_client_ref
  ON public.hms_lab_orders (organization_id, client_ref) WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_lab_orders_prescription
  ON public.hms_lab_orders (prescription_id) WHERE prescription_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_invoices_lab_order
  ON public.hms_invoices (lab_order_id) WHERE lab_order_id IS NOT NULL;

ALTER TABLE public.hms_lab_order_items
  ADD COLUMN IF NOT EXISTS results jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS package_name text NULL,
  ADD COLUMN IF NOT EXISTS sample_type text NULL,
  ADD COLUMN IF NOT EXISTS method text NULL;

-- Tests the doctor chose on a draft; they are ordered when it is finished.
ALTER TABLE public.hms_prescriptions
  ADD COLUMN IF NOT EXISTS lab_test_ids uuid[] NOT NULL DEFAULT '{}';

-- ---------------------------------------------------------------------------
-- 3. Who signs, and every approved version of a report
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_lab_signatories (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  qualification text NOT NULL,
  registration_no text NOT NULL,
  -- A small picture of the signature, as a data URL. Never a public link.
  signature text NULL CHECK (length(signature) <= 200000),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hms_lab_report_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lab_order_id uuid NOT NULL REFERENCES public.hms_lab_orders(id) ON DELETE CASCADE,
  version_no integer NOT NULL,
  -- The tests and results exactly as they were approved.
  items jsonb NOT NULL,
  -- Why this version replaced the one before it.
  reason text NULL,
  approved_by uuid NULL REFERENCES public.hms_lab_signatories(user_id) ON DELETE SET NULL,
  approver_name text NULL,
  approver_qualification text NULL,
  approver_registration_no text NULL,
  approved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_lab_report_versions_key UNIQUE (lab_order_id, version_no)
);

-- Read and written only by the API, which uses the service role.
ALTER TABLE public.hms_lab_signatories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hms_lab_report_versions ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 4. Bring tests, results and finished orders made before this along.
--    The old unit, range and result columns are left as they are.
-- ---------------------------------------------------------------------------
UPDATE public.hms_lab_tests t
SET parameters = jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
  'id', gen_random_uuid(),
  'name', t.name,
  'type', CASE WHEN r.parts IS NOT NULL OR NULLIF(trim(t.unit), '') IS NOT NULL THEN 'number' ELSE 'text' END,
  'unit', NULLIF(trim(t.unit), ''),
  'ranges', CASE
    WHEN r.parts IS NOT NULL
      THEN jsonb_build_array(jsonb_build_object('low', r.parts[1]::numeric, 'high', r.parts[2]::numeric))
    WHEN NULLIF(trim(t.reference_range), '') IS NOT NULL
      THEN jsonb_build_array(jsonb_build_object('text', trim(t.reference_range)))
    ELSE '[]'::jsonb
  END
)))
FROM (
  SELECT id, regexp_match(reference_range, '^\s*(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*$') AS parts
  FROM public.hms_lab_tests
) r
WHERE r.id = t.id AND t.parameters = '[]'::jsonb AND t.package_test_ids = '{}';

UPDATE public.hms_lab_order_items i
SET results = jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
  'id', COALESCE((SELECT t.parameters->0->>'id' FROM public.hms_lab_tests t WHERE t.id = i.lab_test_id), i.id::text),
  'name', i.test_name,
  'value', i.result_value,
  'unit', NULLIF(trim(i.result_unit), ''),
  'range', NULLIF(trim(i.reference_range), ''),
  'flag', CASE WHEN i.is_abnormal THEN 'A' END
)))
WHERE i.results = '[]'::jsonb AND NULLIF(trim(i.result_value), '') IS NOT NULL;

UPDATE public.hms_lab_order_items i SET sample_type = t.sample_type
FROM public.hms_lab_tests t
WHERE t.id = i.lab_test_id AND i.sample_type IS NULL AND t.sample_type IS NOT NULL;

INSERT INTO public.hms_lab_report_versions (organization_id, lab_order_id, version_no, items, approved_at)
SELECT o.organization_id, o.id, 1, (
  SELECT COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', i.id, 'test_name', i.test_name, 'sample_type', i.sample_type,
    'results', i.results, 'result_notes', i.result_notes
  )) ORDER BY i.line_no), '[]'::jsonb)
  FROM public.hms_lab_order_items i WHERE i.lab_order_id = o.id AND i.status <> 'cancelled'
), COALESCE(o.completed_at, o.updated_at)
FROM public.hms_lab_orders o
WHERE o.status = 'completed' AND o.report_version = 0
ON CONFLICT (lab_order_id, version_no) DO NOTHING;
UPDATE public.hms_lab_orders SET report_version = 1 WHERE status = 'completed' AND report_version = 0;

NOTIFY pgrst, 'reload schema';

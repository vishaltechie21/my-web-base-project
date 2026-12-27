-- 102: Form 16, the yearly salary and tax certificate. Safe to run more than once.

-- Form 16 adds up monthly payroll, so those tables have to be there first.
DO $$
BEGIN
  IF to_regclass('public.payroll_runs') IS NULL OR to_regclass('public.payroll_run_employees') IS NULL THEN
    RAISE EXCEPTION 'Run 096_consolidate_payroll_schema.sql first, then run this file again.';
  END IF;
END $$;

-- One row per employee and financial year (2025 means April 2025 to March 2026).
-- `data` is a full copy of what is printed, so an issued certificate does not
-- change when an address, a salary or a tax rate changes later.
CREATE TABLE IF NOT EXISTS public.form16_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  financial_year integer NOT NULL CHECK (financial_year BETWEEN 2000 AND 2100),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued')),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  issued_at timestamptz,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, financial_year, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_form16_employee ON public.form16_certificates (employee_id, status);

-- Holds PAN and income. Read and written only by the API, which uses the service
-- role: with row level security on and no policy, the browser's own key cannot.
ALTER TABLE public.form16_certificates ENABLE ROW LEVEL SECURITY;

-- Employer name, address, PAN, TAN and signatory, copied into each certificate.
ALTER TABLE public.payroll_settings
  ADD COLUMN IF NOT EXISTS form16_employer jsonb NOT NULL DEFAULT '{}'::jsonb;

-- The Form 16 list for one year: everyone with finalized payroll or a saved
-- certificate. Added up here so the API does not fetch every payslip.
CREATE OR REPLACE FUNCTION public.form16_register(p_organization_id uuid, p_year integer)
RETURNS TABLE (
  employee_id uuid,
  name text,
  employee_code text,
  department text,
  pan_number text,
  months integer,
  gross numeric,
  tds numeric,
  status text,
  issued_at timestamptz
)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  WITH paid AS (
    SELECT pre.employee_id,
           count(*)::integer AS months,
           sum(pre.gross) AS gross,
           sum(COALESCE((
             SELECT sum((line->>'amount')::numeric)
             FROM jsonb_array_elements(
               CASE jsonb_typeof(pre.lines) WHEN 'array' THEN pre.lines ELSE '[]'::jsonb END
             ) AS line
             WHERE line->>'component_code' = 'TDS'
           ), 0)) AS tds
    FROM payroll_runs run
    JOIN payroll_run_employees pre ON pre.run_id = run.id
    WHERE run.organization_id = p_organization_id
      AND run.status IN ('approved', 'locked', 'paid')
      AND pre.status = 'ok'
      AND run.year * 12 + run.month BETWEEN p_year * 12 + 4 AND (p_year + 1) * 12 + 3
    GROUP BY pre.employee_id
  ), certificate AS (
    SELECT c.employee_id, c.status, c.issued_at
    FROM form16_certificates c
    WHERE c.organization_id = p_organization_id AND c.financial_year = p_year
  )
  SELECT u.id, u.name::text, u.employee_id::text, u.department::text, u.pan_number::text,
         COALESCE(paid.months, 0), COALESCE(paid.gross, 0), COALESCE(paid.tds, 0),
         COALESCE(certificate.status, 'not_prepared'), certificate.issued_at
  FROM paid
  FULL JOIN certificate ON certificate.employee_id = paid.employee_id
  JOIN users u ON u.id = COALESCE(paid.employee_id, certificate.employee_id)
  ORDER BY u.name, u.id
$$;

REVOKE ALL ON FUNCTION public.form16_register(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.form16_register(uuid, integer) TO service_role;

-- Let the API see the new table and function right away.
NOTIFY pgrst, 'reload schema';

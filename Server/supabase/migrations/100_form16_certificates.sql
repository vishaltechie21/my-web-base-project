-- 100_form16_certificates.sql
-- HRMS: table form16_certificates

BEGIN;

CREATE TABLE IF NOT EXISTS public.form16_certificates (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  financial_year integer NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  issued_at timestamptz,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT form16_certificates_pkey PRIMARY KEY (id),
  CONSTRAINT form16_certificates_organization_id_financial_year_employee_key UNIQUE (organization_id, financial_year, employee_id),
  CONSTRAINT form16_certificates_financial_year_check CHECK (financial_year >= 2000 AND financial_year <= 2100),
  CONSTRAINT form16_certificates_status_check CHECK (status IN ('draft', 'issued')),
  CONSTRAINT form16_certificates_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT form16_certificates_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT form16_certificates_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_form16_employee ON public.form16_certificates (employee_id, status);

ALTER TABLE public.form16_certificates ENABLE ROW LEVEL SECURITY;

COMMIT;

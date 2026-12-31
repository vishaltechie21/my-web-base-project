-- 095_employee_loans.sql
-- HRMS: table employee_loans

BEGIN;

CREATE TABLE IF NOT EXISTS public.employee_loans (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  principal numeric(14,2) NOT NULL,
  emi numeric(14,2) NOT NULL,
  start_month integer NOT NULL,
  start_year integer NOT NULL,
  outstanding numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'active',
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  repayments jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT employee_loans_pkey PRIMARY KEY (id),
  CONSTRAINT employee_loans_principal_check CHECK (principal > 0),
  CONSTRAINT employee_loans_emi_check CHECK (emi > 0),
  CONSTRAINT employee_loans_start_month_check CHECK (start_month >= 1 AND start_month <= 12),
  CONSTRAINT employee_loans_start_year_check CHECK (start_year >= 2000),
  CONSTRAINT employee_loans_outstanding_check CHECK (outstanding >= 0),
  CONSTRAINT employee_loans_status_check CHECK (status IN ('active', 'paused', 'closed')),
  CONSTRAINT employee_loans_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT employee_loans_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_employee_loans_org ON public.employee_loans (organization_id);
CREATE INDEX IF NOT EXISTS idx_employee_loans_emp ON public.employee_loans (employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_loans_status ON public.employee_loans (status);

CREATE OR REPLACE TRIGGER trg_employee_loans_updated_at BEFORE UPDATE ON public.employee_loans
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

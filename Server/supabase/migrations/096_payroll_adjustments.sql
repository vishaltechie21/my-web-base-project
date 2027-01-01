-- 096_payroll_adjustments.sql
-- HRMS: table payroll_adjustments

BEGIN;

CREATE TABLE IF NOT EXISTS public.payroll_adjustments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  month integer NOT NULL,
  year integer NOT NULL,
  component_id uuid,
  label text NOT NULL,
  type text NOT NULL,
  amount numeric(14,2) NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payroll_adjustments_pkey PRIMARY KEY (id),
  CONSTRAINT payroll_adjustments_month_check CHECK (month >= 1 AND month <= 12),
  CONSTRAINT payroll_adjustments_year_check CHECK (year >= 2000),
  CONSTRAINT payroll_adjustments_type_check CHECK (type IN ('earning', 'deduction')),
  CONSTRAINT payroll_adjustments_amount_check CHECK (amount > 0),
  CONSTRAINT payroll_adjustments_status_check CHECK (status IN ('pending', 'applied', 'cancelled')),
  CONSTRAINT payroll_adjustments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT payroll_adjustments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT payroll_adjustments_component_id_fkey FOREIGN KEY (component_id) REFERENCES public.salary_components(id) ON DELETE SET NULL,
  CONSTRAINT payroll_adjustments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_org ON public.payroll_adjustments (organization_id);
CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_emp_period ON public.payroll_adjustments (employee_id, month, year);
CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_status ON public.payroll_adjustments (status);

CREATE OR REPLACE TRIGGER trg_payroll_adjustments_updated_at BEFORE UPDATE ON public.payroll_adjustments
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

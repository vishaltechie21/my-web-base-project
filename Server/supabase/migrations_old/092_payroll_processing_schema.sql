-- ============================================================================
-- Migration: 092_payroll_processing_schema.sql
-- Description: Processing schema for payroll runs, line calculations, adjustments,
--              employee loans, repayments, and immutable audit logs.
-- ============================================================================

-- 1. Payroll Runs
CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INTEGER NOT NULL CHECK (year >= 2000),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'calculated', 'under_review', 'approved', 'locked', 'paid')),
  total_gross NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_deductions NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_contributions NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_net NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  employee_count INTEGER NOT NULL DEFAULT 0,
  processed_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  approved_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  locked_at TIMESTAMPTZ NULL,
  paid_at TIMESTAMPTZ NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payroll_runs_org_month_year_key UNIQUE (organization_id, month, year)
);

CREATE INDEX IF NOT EXISTS idx_payroll_runs_org ON public.payroll_runs(organization_id);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_status ON public.payroll_runs(status);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_period ON public.payroll_runs(month, year);

-- 2. Payroll Run Employees
CREATE TABLE IF NOT EXISTS public.payroll_run_employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  days_in_month NUMERIC(5,2) NOT NULL DEFAULT 30,
  paid_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  lop_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  present_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  leave_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  holidays NUMERIC(5,2) NOT NULL DEFAULT 0,
  weekly_offs NUMERIC(5,2) NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(6,2) NOT NULL DEFAULT 0,
  gross NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_deductions NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_contributions NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  net_pay NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'on_hold', 'error')),
  hold_reason TEXT NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payroll_run_employees_run_emp_key UNIQUE (run_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_run ON public.payroll_run_employees(run_id);
CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_emp ON public.payroll_run_employees(employee_id);
CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_status ON public.payroll_run_employees(status);

-- 3. Payroll Run Lines (Component-level derivation + calculation trace)
CREATE TABLE IF NOT EXISTS public.payroll_run_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_employee_id UUID NOT NULL REFERENCES public.payroll_run_employees(id) ON DELETE CASCADE,
  component_id UUID NULL REFERENCES public.salary_components(id) ON DELETE SET NULL,
  component_code TEXT NOT NULL,
  component_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'deduction', 'contribution')),
  amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  calculation_trace JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payroll_run_lines_run_emp ON public.payroll_run_lines(run_employee_id);
CREATE INDEX IF NOT EXISTS idx_payroll_run_lines_code ON public.payroll_run_lines(component_code);

-- 4. Payroll Adjustments (One-time additions/deductions: arrears, bonus, advance recovery, reimbursements)
CREATE TABLE IF NOT EXISTS public.payroll_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INTEGER NOT NULL CHECK (year >= 2000),
  component_id UUID NULL REFERENCES public.salary_components(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('earning', 'deduction')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'cancelled')),
  created_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_org ON public.payroll_adjustments(organization_id);
CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_emp_period ON public.payroll_adjustments(employee_id, month, year);
CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_status ON public.payroll_adjustments(status);

-- 5. Employee Loans
CREATE TABLE IF NOT EXISTS public.employee_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  principal NUMERIC(14,2) NOT NULL CHECK (principal > 0),
  emi NUMERIC(14,2) NOT NULL CHECK (emi > 0),
  start_month INTEGER NOT NULL CHECK (start_month BETWEEN 1 AND 12),
  start_year INTEGER NOT NULL CHECK (start_year >= 2000),
  outstanding NUMERIC(14,2) NOT NULL CHECK (outstanding >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'closed')),
  reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_employee_loans_org ON public.employee_loans(organization_id);
CREATE INDEX IF NOT EXISTS idx_employee_loans_emp ON public.employee_loans(employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_loans_status ON public.employee_loans(status);

-- 6. Employee Loan Repayments
CREATE TABLE IF NOT EXISTS public.employee_loan_repayments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES public.employee_loans(id) ON DELETE CASCADE,
  run_employee_id UUID NULL REFERENCES public.payroll_run_employees(id) ON DELETE SET NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  repayment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loan_repayments_loan ON public.employee_loan_repayments(loan_id);
CREATE INDEX IF NOT EXISTS idx_loan_repayments_run_emp ON public.employee_loan_repayments(run_employee_id);

-- 7. Payroll Audit Log
CREATE TABLE IF NOT EXISTS public.payroll_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  entity TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  old_value JSONB NULL,
  new_value JSONB NULL,
  user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payroll_audit_log_org ON public.payroll_audit_log(organization_id);
CREATE INDEX IF NOT EXISTS idx_payroll_audit_log_entity ON public.payroll_audit_log(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_payroll_audit_log_at ON public.payroll_audit_log(at DESC);

-- 8. Hard Rule 5: Locked Run Immutability Guards
CREATE OR REPLACE FUNCTION public.fn_guard_locked_payroll_run()
RETURNS TRIGGER AS $$
DECLARE
  v_run_status TEXT;
BEGIN
  -- If updating payroll_runs itself:
  IF TG_TABLE_NAME = 'payroll_runs' THEN
    IF OLD.status IN ('locked', 'paid') THEN
      -- Only allow transition if admin is reopening with audit log
      IF NEW.status = OLD.status AND OLD.status = 'locked' THEN
        RAISE EXCEPTION 'Cannot modify a locked payroll run (Run ID: %). Reopen it with an audit justification first.', OLD.id;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- If updating payroll_run_employees:
  IF TG_TABLE_NAME = 'payroll_run_employees' THEN
    SELECT status INTO v_run_status FROM public.payroll_runs WHERE id = COALESCE(NEW.run_id, OLD.run_id);
    IF v_run_status IN ('locked', 'paid') THEN
      RAISE EXCEPTION 'Cannot modify employee record in a locked or paid payroll run.';
    END IF;
    RETURN NEW;
  END IF;

  -- If updating payroll_run_lines:
  IF TG_TABLE_NAME = 'payroll_run_lines' THEN
    SELECT pr.status INTO v_run_status
    FROM public.payroll_run_employees pre
    JOIN public.payroll_runs pr ON pr.id = pre.run_id
    WHERE pre.id = COALESCE(NEW.run_employee_id, OLD.run_employee_id);

    IF v_run_status IN ('locked', 'paid') THEN
      RAISE EXCEPTION 'Cannot modify calculation lines in a locked or paid payroll run.';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_locked_payroll_run ON public.payroll_runs;
CREATE TRIGGER trg_guard_locked_payroll_run
  BEFORE UPDATE OR DELETE ON public.payroll_runs
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_locked_payroll_run();

DROP TRIGGER IF EXISTS trg_guard_locked_payroll_employees ON public.payroll_run_employees;
CREATE TRIGGER trg_guard_locked_payroll_employees
  BEFORE INSERT OR UPDATE OR DELETE ON public.payroll_run_employees
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_locked_payroll_run();

DROP TRIGGER IF EXISTS trg_guard_locked_payroll_lines ON public.payroll_run_lines;
CREATE TRIGGER trg_guard_locked_payroll_lines
  BEFORE INSERT OR UPDATE OR DELETE ON public.payroll_run_lines
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_locked_payroll_run();

-- Touch updated_at triggers
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'fn_touch_updated_at') THEN
    CREATE OR REPLACE TRIGGER trg_payroll_runs_updated_at BEFORE UPDATE ON public.payroll_runs FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_payroll_run_employees_updated_at BEFORE UPDATE ON public.payroll_run_employees FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_payroll_adjustments_updated_at BEFORE UPDATE ON public.payroll_adjustments FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_employee_loans_updated_at BEFORE UPDATE ON public.employee_loans FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
  END IF;
END $$;

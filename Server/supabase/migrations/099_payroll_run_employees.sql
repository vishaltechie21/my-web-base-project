-- 099_payroll_run_employees.sql
-- HRMS: table payroll_run_employees

BEGIN;

CREATE TABLE IF NOT EXISTS public.payroll_run_employees (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  days_in_month numeric(5,2) NOT NULL DEFAULT 30,
  paid_days numeric(5,2) NOT NULL DEFAULT 0,
  lop_days numeric(5,2) NOT NULL DEFAULT 0,
  present_days numeric(5,2) NOT NULL DEFAULT 0,
  leave_days numeric(5,2) NOT NULL DEFAULT 0,
  holidays numeric(5,2) NOT NULL DEFAULT 0,
  weekly_offs numeric(5,2) NOT NULL DEFAULT 0,
  overtime_hours numeric(6,2) NOT NULL DEFAULT 0,
  gross numeric(14,2) NOT NULL DEFAULT 0.00,
  total_deductions numeric(14,2) NOT NULL DEFAULT 0.00,
  total_contributions numeric(14,2) NOT NULL DEFAULT 0.00,
  net_pay numeric(14,2) NOT NULL DEFAULT 0.00,
  status text NOT NULL DEFAULT 'ok',
  hold_reason text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  payslip_meta jsonb,
  CONSTRAINT payroll_run_employees_pkey PRIMARY KEY (id),
  CONSTRAINT payroll_run_employees_run_emp_key UNIQUE (run_id, employee_id),
  CONSTRAINT payroll_run_employees_status_check CHECK (status IN ('ok', 'on_hold', 'error')),
  CONSTRAINT payroll_run_employees_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  CONSTRAINT payroll_run_employees_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_run ON public.payroll_run_employees (run_id);
CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_emp ON public.payroll_run_employees (employee_id);
CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_status ON public.payroll_run_employees (status);

CREATE OR REPLACE TRIGGER trg_payroll_run_employees_updated_at BEFORE UPDATE ON public.payroll_run_employees
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();
CREATE OR REPLACE TRIGGER trg_guard_locked_payroll_employees BEFORE INSERT OR DELETE OR UPDATE ON public.payroll_run_employees
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_locked_payroll_run();

COMMIT;

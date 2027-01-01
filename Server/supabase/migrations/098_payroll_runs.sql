-- 098_payroll_runs.sql
-- HRMS: table payroll_runs

BEGIN;

CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  month integer NOT NULL,
  year integer NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  total_gross numeric(14,2) NOT NULL DEFAULT 0.00,
  total_deductions numeric(14,2) NOT NULL DEFAULT 0.00,
  total_contributions numeric(14,2) NOT NULL DEFAULT 0.00,
  total_net numeric(14,2) NOT NULL DEFAULT 0.00,
  employee_count integer NOT NULL DEFAULT 0,
  processed_by uuid,
  approved_by uuid,
  locked_at timestamptz,
  paid_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payroll_runs_pkey PRIMARY KEY (id),
  CONSTRAINT payroll_runs_org_month_year_key UNIQUE (organization_id, month, year),
  CONSTRAINT payroll_runs_month_check CHECK (month >= 1 AND month <= 12),
  CONSTRAINT payroll_runs_year_check CHECK (year >= 2000),
  CONSTRAINT payroll_runs_status_check CHECK (status IN ('draft', 'calculated', 'under_review', 'approved', 'locked', 'paid')),
  CONSTRAINT payroll_runs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT payroll_runs_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT payroll_runs_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_payroll_runs_org ON public.payroll_runs (organization_id);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_status ON public.payroll_runs (status);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_period ON public.payroll_runs (month, year);

-- Immutability Guard & Component Cascade Cleanup Triggers
CREATE OR REPLACE FUNCTION public.fn_guard_locked_payroll_run()
RETURNS TRIGGER AS $$
DECLARE
  v_run_id UUID;
  v_run_status TEXT;
BEGIN
  IF TG_TABLE_NAME = 'payroll_runs' THEN
    IF TG_OP = 'DELETE' THEN
      IF OLD.status IN ('locked', 'paid') THEN
        RAISE EXCEPTION 'Cannot delete a locked or paid payroll run (Run ID: %). Reopen it first.', OLD.id;
      END IF;
      RETURN OLD;
    END IF;

    IF OLD.status IN ('locked', 'paid') THEN
      IF NEW.status = OLD.status AND OLD.status = 'locked' THEN
        RAISE EXCEPTION 'Cannot modify a locked payroll run (Run ID: %). Reopen it with an audit justification first.', OLD.id;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'payroll_run_employees' THEN
    IF TG_OP = 'DELETE' THEN
      v_run_id := OLD.run_id;
    ELSE
      v_run_id := NEW.run_id;
    END IF;

    SELECT status INTO v_run_status
    FROM public.payroll_runs
    WHERE id = v_run_id;

    IF v_run_status IN ('locked', 'paid') THEN
      -- Allow updating ONLY payslip_meta (+ updated_at) on released runs so PDF download version tracking works
      IF TG_OP = 'UPDATE' THEN
        IF NEW.run_id IS NOT DISTINCT FROM OLD.run_id
           AND NEW.employee_id IS NOT DISTINCT FROM OLD.employee_id
           AND NEW.days_in_month IS NOT DISTINCT FROM OLD.days_in_month
           AND NEW.paid_days IS NOT DISTINCT FROM OLD.paid_days
           AND NEW.lop_days IS NOT DISTINCT FROM OLD.lop_days
           AND NEW.present_days IS NOT DISTINCT FROM OLD.present_days
           AND NEW.leave_days IS NOT DISTINCT FROM OLD.leave_days
           AND NEW.holidays IS NOT DISTINCT FROM OLD.holidays
           AND NEW.weekly_offs IS NOT DISTINCT FROM OLD.weekly_offs
           AND NEW.overtime_hours IS NOT DISTINCT FROM OLD.overtime_hours
           AND NEW.gross IS NOT DISTINCT FROM OLD.gross
           AND NEW.total_deductions IS NOT DISTINCT FROM OLD.total_deductions
           AND NEW.total_contributions IS NOT DISTINCT FROM OLD.total_contributions
           AND NEW.net_pay IS NOT DISTINCT FROM OLD.net_pay
           AND NEW.status IS NOT DISTINCT FROM OLD.status
           AND NEW.hold_reason IS NOT DISTINCT FROM OLD.hold_reason
           AND NEW.notes IS NOT DISTINCT FROM OLD.notes
           AND NEW.lines IS NOT DISTINCT FROM OLD.lines THEN
          RETURN NEW;
        END IF;
      END IF;

      RAISE EXCEPTION 'Cannot modify employee record or calculation lines in a locked or paid payroll run.';
    END IF;

    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_payroll_runs_updated_at BEFORE UPDATE ON public.payroll_runs
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();
CREATE OR REPLACE TRIGGER trg_guard_locked_payroll_run BEFORE DELETE OR UPDATE ON public.payroll_runs
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_locked_payroll_run();

COMMIT;

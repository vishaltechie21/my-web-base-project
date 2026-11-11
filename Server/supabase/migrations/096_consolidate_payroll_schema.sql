-- ============================================================================
-- Migration: 096_consolidate_payroll_schema.sql
-- Description: Consolidates the HRMS Payroll database into 9 clean tables
--              (eliminating 7 child/meta tables via JSONB columns and dropping
--               3 dead legacy tables: payroll, payroll_config, payroll_sync_logs).
--
-- Final 9 Tables:
--   1. public.payroll_settings             (+ statutory_configs, payslip_templates JSONB)
--   2. public.salary_components
--   3. public.salary_structures            (+ components JSONB)
--   4. public.employee_salary_assignments  (+ overrides JSONB)
--   5. public.payroll_runs
--   6. public.payroll_run_employees        (+ lines, payslip_meta JSONB)
--   7. public.payroll_adjustments
--   8. public.employee_loans               (+ repayments JSONB)
--   9. public.payroll_audit_log
--
-- Idempotent: safe on empty DB, 091-only DB, 091-094 DB, or partial states.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Ensure employee/leave payroll helper columns (from 094) exist
-- ----------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS uan_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS esi_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS bank_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS date_of_exit DATE NULL;

CREATE INDEX IF NOT EXISTS idx_users_uan_number ON public.users(uan_number) WHERE uan_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_esi_number ON public.users(esi_number) WHERE esi_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_date_of_exit ON public.users(date_of_exit) WHERE date_of_exit IS NOT NULL;

ALTER TABLE public.leave_types
  ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT true;

UPDATE public.leave_types
SET is_paid = false
WHERE is_paid = true AND (
  name ILIKE '%unpaid%' OR
  name ILIKE '%loss of pay%' OR
  name ILIKE '%lop%'
);

-- ----------------------------------------------------------------------------
-- 1. Payroll Settings (+ embedded statutory_configs & payslip_templates JSONB)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payroll_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  financial_year_start_month INTEGER NOT NULL DEFAULT 4 CHECK (financial_year_start_month BETWEEN 1 AND 12),
  pay_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (pay_cycle IN ('monthly', 'bi_weekly', 'weekly')),
  days_basis TEXT NOT NULL DEFAULT 'calendar' CHECK (days_basis IN ('calendar', 'fixed_30', 'working_days')),
  rounding_rule TEXT NOT NULL DEFAULT 'round_half_up' CHECK (rounding_rule IN ('round_half_up', 'round_up', 'round_down', 'nearest_whole_rupee', 'none')),
  round_net_to_whole_rupee BOOLEAN NOT NULL DEFAULT true,
  pay_day INTEGER NOT NULL DEFAULT 1 CHECK (pay_day BETWEEN 1 AND 31),
  lop_from_attendance BOOLEAN NOT NULL DEFAULT true,
  include_weekly_off_as_paid BOOLEAN NOT NULL DEFAULT true,
  currency TEXT NOT NULL DEFAULT 'INR',
  statutory_configs JSONB NOT NULL DEFAULT '{}'::jsonb,
  payslip_templates JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payroll_settings_org_unique UNIQUE (organization_id)
);

ALTER TABLE public.payroll_settings
  ADD COLUMN IF NOT EXISTS statutory_configs JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS payslip_templates JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_payroll_settings_org ON public.payroll_settings(organization_id);

-- ----------------------------------------------------------------------------
-- 2. Salary Components
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.salary_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'deduction', 'contribution')),
  calc_type TEXT NOT NULL CHECK (calc_type IN ('fixed', 'percentage', 'formula', 'attendance_based', 'slab')),
  percentage_of TEXT NULL,
  default_value NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  formula TEXT NULL,
  is_taxable BOOLEAN NOT NULL DEFAULT true,
  is_statutory BOOLEAN NOT NULL DEFAULT false,
  is_part_of_ctc BOOLEAN NOT NULL DEFAULT true,
  is_pro_rata BOOLEAN NOT NULL DEFAULT true,
  is_recurring BOOLEAN NOT NULL DEFAULT true,
  show_on_payslip BOOLEAN NOT NULL DEFAULT true,
  payslip_order INTEGER NOT NULL DEFAULT 0,
  min_value NUMERIC(14,2) NULL,
  max_value NUMERIC(14,2) NULL,
  effective_from DATE NULL DEFAULT CURRENT_DATE,
  effective_to DATE NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT salary_components_org_code_key UNIQUE (organization_id, code)
);

CREATE INDEX IF NOT EXISTS idx_salary_components_org ON public.salary_components(organization_id);
CREATE INDEX IF NOT EXISTS idx_salary_components_type ON public.salary_components(type);
CREATE INDEX IF NOT EXISTS idx_salary_components_active ON public.salary_components(is_active);

-- ----------------------------------------------------------------------------
-- 3. Salary Structures (+ embedded components JSONB)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.salary_structures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  components JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT salary_structures_org_name_key UNIQUE (organization_id, name)
);

ALTER TABLE public.salary_structures
  ADD COLUMN IF NOT EXISTS components JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_salary_structures_org ON public.salary_structures(organization_id);

-- ----------------------------------------------------------------------------
-- 4. Employee Salary Assignments (+ embedded overrides JSONB)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employee_salary_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  structure_id UUID NOT NULL REFERENCES public.salary_structures(id) ON DELETE RESTRICT,
  ctc_annual NUMERIC(14,2) NOT NULL CHECK (ctc_annual >= 0),
  gross_monthly NUMERIC(14,2) NULL CHECK (gross_monthly IS NULL OR gross_monthly >= 0),
  effective_from DATE NOT NULL,
  effective_to DATE NULL CHECK (effective_to IS NULL OR effective_to >= effective_from),
  revision_reason TEXT NULL,
  created_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  overrides JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.employee_salary_assignments
  ADD COLUMN IF NOT EXISTS overrides JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_org ON public.employee_salary_assignments(organization_id);
CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_emp ON public.employee_salary_assignments(employee_id);
CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_dates ON public.employee_salary_assignments(employee_id, effective_from, effective_to);

CREATE OR REPLACE FUNCTION public.fn_validate_salary_assignment_overlap()
RETURNS TRIGGER AS $$
DECLARE
  v_overlap_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO v_overlap_count
  FROM public.employee_salary_assignments
  WHERE employee_id = NEW.employee_id
    AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
    AND (
      (NEW.effective_to IS NULL AND (effective_to IS NULL OR effective_to >= NEW.effective_from))
      OR
      (NEW.effective_to IS NOT NULL AND effective_from <= NEW.effective_to AND (effective_to IS NULL OR effective_to >= NEW.effective_from))
    );

  IF v_overlap_count > 0 THEN
    RAISE EXCEPTION 'Overlapping salary assignment exists for employee % in date range % to %',
      NEW.employee_id, NEW.effective_from, COALESCE(NEW.effective_to::text, 'indefinite');
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_salary_assignment_overlap ON public.employee_salary_assignments;
CREATE TRIGGER trg_validate_salary_assignment_overlap
  BEFORE INSERT OR UPDATE ON public.employee_salary_assignments
  FOR EACH ROW EXECUTE FUNCTION public.fn_validate_salary_assignment_overlap();

-- ----------------------------------------------------------------------------
-- 5. Payroll Runs
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 6. Payroll Run Employees (+ embedded lines & payslip_meta JSONB)
-- ----------------------------------------------------------------------------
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
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  payslip_meta JSONB NULL DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payroll_run_employees_run_emp_key UNIQUE (run_id, employee_id)
);

ALTER TABLE public.payroll_run_employees
  ADD COLUMN IF NOT EXISTS lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS payslip_meta JSONB NULL DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_run ON public.payroll_run_employees(run_id);
CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_emp ON public.payroll_run_employees(employee_id);
CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_status ON public.payroll_run_employees(status);

-- ----------------------------------------------------------------------------
-- 7. Payroll Adjustments
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 8. Employee Loans (+ embedded repayments JSONB)
-- ----------------------------------------------------------------------------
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
  repayments JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.employee_loans
  ADD COLUMN IF NOT EXISTS repayments JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_employee_loans_org ON public.employee_loans(organization_id);
CREATE INDEX IF NOT EXISTS idx_employee_loans_emp ON public.employee_loans(employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_loans_status ON public.employee_loans(status);

-- ----------------------------------------------------------------------------
-- 9. Payroll Audit Log
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 10. Migrate Any Existing Data From Consolidated Tables Before Dropping Them
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  -- 10.1 statutory_config -> payroll_settings.statutory_configs
  IF to_regclass('public.statutory_config') IS NOT NULL THEN
    INSERT INTO public.payroll_settings (organization_id)
    SELECT DISTINCT organization_id
    FROM public.statutory_config
    ON CONFLICT (organization_id) DO NOTHING;

    UPDATE public.payroll_settings ps
    SET statutory_configs = migrated.configs || COALESCE(ps.statutory_configs, '{}'::jsonb)
    FROM (
      SELECT
        latest.organization_id,
        jsonb_object_agg(
          latest.type,
          jsonb_build_object(
            'id', latest.id,
            'organization_id', latest.organization_id,
            'type', latest.type,
            'config', latest.config,
            'effective_from', latest.effective_from::text,
            'effective_to', CASE WHEN latest.effective_to IS NULL THEN NULL ELSE latest.effective_to::text END,
            'created_at', latest.created_at,
            'updated_at', latest.updated_at
          )
        ) AS configs
      FROM (
        SELECT DISTINCT ON (organization_id, type)
          id, organization_id, type, config, effective_from, effective_to, created_at, updated_at
        FROM public.statutory_config
        ORDER BY organization_id, type, effective_from DESC, created_at DESC
      ) latest
      GROUP BY latest.organization_id
    ) migrated
    WHERE ps.organization_id = migrated.organization_id;
  END IF;

  -- 10.2 payslip_templates -> payroll_settings.payslip_templates
  IF to_regclass('public.payslip_templates') IS NOT NULL THEN
    INSERT INTO public.payroll_settings (organization_id)
    SELECT DISTINCT organization_id
    FROM public.payslip_templates
    ON CONFLICT (organization_id) DO NOTHING;

    UPDATE public.payroll_settings ps
    SET payslip_templates = migrated.tpls
    FROM (
      SELECT
        organization_id,
        jsonb_agg(
          jsonb_build_object(
            'id', id,
            'organization_id', organization_id,
            'name', name,
            'layout', layout,
            'is_default', is_default,
            'created_at', created_at,
            'updated_at', updated_at
          )
          ORDER BY is_default DESC, name ASC
        ) AS tpls
      FROM public.payslip_templates
      GROUP BY organization_id
    ) migrated
    WHERE ps.organization_id = migrated.organization_id
      AND jsonb_array_length(COALESCE(ps.payslip_templates, '[]'::jsonb)) = 0;
  END IF;

  -- 10.3 salary_structure_components -> salary_structures.components
  IF to_regclass('public.salary_structure_components') IS NOT NULL THEN
    UPDATE public.salary_structures ss
    SET components = migrated.comps
    FROM (
      SELECT
        structure_id,
        jsonb_agg(
          jsonb_build_object(
            'id', id,
            'structure_id', structure_id,
            'component_id', component_id,
            'sort_order', sort_order,
            'override_calc_type', override_calc_type,
            'override_value', override_value,
            'override_formula', override_formula,
            'created_at', created_at,
            'updated_at', updated_at
          )
          ORDER BY sort_order ASC, created_at ASC
        ) AS comps
      FROM public.salary_structure_components
      GROUP BY structure_id
    ) migrated
    WHERE ss.id = migrated.structure_id
      AND jsonb_array_length(COALESCE(ss.components, '[]'::jsonb)) = 0;
  END IF;

  -- 10.4 employee_component_overrides -> employee_salary_assignments.overrides
  IF to_regclass('public.employee_component_overrides') IS NOT NULL THEN
    UPDATE public.employee_salary_assignments esa
    SET overrides = migrated.ov_list
    FROM (
      SELECT
        assignment_id,
        jsonb_agg(
          jsonb_build_object(
            'id', id,
            'assignment_id', assignment_id,
            'component_id', component_id,
            'fixed_value', fixed_value,
            'percentage', percentage,
            'created_at', created_at,
            'updated_at', updated_at
          )
          ORDER BY created_at ASC
        ) AS ov_list
      FROM public.employee_component_overrides
      GROUP BY assignment_id
    ) migrated
    WHERE esa.id = migrated.assignment_id
      AND jsonb_array_length(COALESCE(esa.overrides, '[]'::jsonb)) = 0;
  END IF;

  -- 10.5 payroll_run_lines -> payroll_run_employees.lines
  IF to_regclass('public.payroll_run_lines') IS NOT NULL THEN
    UPDATE public.payroll_run_employees pre
    SET lines = migrated.line_list
    FROM (
      SELECT
        run_employee_id,
        jsonb_agg(
          jsonb_build_object(
            'id', id,
            'run_employee_id', run_employee_id,
            'component_id', component_id,
            'component_code', component_code,
            'component_name', component_name,
            'type', type,
            'amount', amount,
            'calculation_trace', calculation_trace,
            'sort_order', sort_order,
            'created_at', created_at
          )
          ORDER BY sort_order ASC, created_at ASC
        ) AS line_list
      FROM public.payroll_run_lines
      GROUP BY run_employee_id
    ) migrated
    WHERE pre.id = migrated.run_employee_id
      AND jsonb_array_length(COALESCE(pre.lines, '[]'::jsonb)) = 0;
  END IF;

  -- 10.6 payslips -> payroll_run_employees.payslip_meta
  IF to_regclass('public.payslips') IS NOT NULL THEN
    UPDATE public.payroll_run_employees pre
    SET payslip_meta = jsonb_build_object(
      'id', p.id,
      'run_employee_id', p.run_employee_id,
      'template_id', p.template_id,
      'pdf_path', p.pdf_path,
      'generated_at', p.generated_at,
      'emailed_at', p.emailed_at,
      'version', p.version,
      'created_at', p.created_at,
      'updated_at', p.updated_at
    )
    FROM public.payslips p
    WHERE pre.id = p.run_employee_id
      AND pre.payslip_meta IS NULL;
  END IF;

  -- 10.7 employee_loan_repayments -> employee_loans.repayments
  IF to_regclass('public.employee_loan_repayments') IS NOT NULL THEN
    UPDATE public.employee_loans el
    SET repayments = migrated.rep_list
    FROM (
      SELECT
        loan_id,
        jsonb_agg(
          jsonb_build_object(
            'id', id,
            'loan_id', loan_id,
            'run_employee_id', run_employee_id,
            'amount', amount,
            'repayment_date', repayment_date::text,
            'notes', notes,
            'created_at', created_at
          )
          ORDER BY repayment_date DESC, created_at DESC
        ) AS rep_list
      FROM public.employee_loan_repayments
      GROUP BY loan_id
    ) migrated
    WHERE el.id = migrated.loan_id
      AND jsonb_array_length(COALESCE(el.repayments, '[]'::jsonb)) = 0;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 11. Immutability Guard & Component Cascade Cleanup Triggers
-- ----------------------------------------------------------------------------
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

DROP TRIGGER IF EXISTS trg_guard_locked_payroll_run ON public.payroll_runs;
CREATE TRIGGER trg_guard_locked_payroll_run
  BEFORE UPDATE OR DELETE ON public.payroll_runs
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_locked_payroll_run();

DROP TRIGGER IF EXISTS trg_guard_locked_payroll_employees ON public.payroll_run_employees;
CREATE TRIGGER trg_guard_locked_payroll_employees
  BEFORE INSERT OR UPDATE OR DELETE ON public.payroll_run_employees
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_locked_payroll_run();

-- Preserve ON DELETE CASCADE semantics inside JSONB arrays when a Salary Component is deleted
CREATE OR REPLACE FUNCTION public.fn_prune_deleted_salary_component()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.salary_structures ss
  SET components = COALESCE(
    (
      SELECT jsonb_agg(elem ORDER BY COALESCE((elem->>'sort_order')::int, 0))
      FROM jsonb_array_elements(COALESCE(ss.components, '[]'::jsonb)) elem
      WHERE elem->>'component_id' IS DISTINCT FROM OLD.id::text
    ),
    '[]'::jsonb
  ),
  updated_at = now()
  WHERE ss.organization_id = OLD.organization_id
    AND ss.components @> jsonb_build_array(jsonb_build_object('component_id', OLD.id::text));

  UPDATE public.employee_salary_assignments esa
  SET overrides = COALESCE(
    (
      SELECT jsonb_agg(elem)
      FROM jsonb_array_elements(COALESCE(esa.overrides, '[]'::jsonb)) elem
      WHERE elem->>'component_id' IS DISTINCT FROM OLD.id::text
    ),
    '[]'::jsonb
  ),
  updated_at = now()
  WHERE esa.organization_id = OLD.organization_id
    AND esa.overrides @> jsonb_build_array(jsonb_build_object('component_id', OLD.id::text));

  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prune_deleted_salary_component ON public.salary_components;
CREATE TRIGGER trg_prune_deleted_salary_component
  AFTER DELETE ON public.salary_components
  FOR EACH ROW EXECUTE FUNCTION public.fn_prune_deleted_salary_component();

-- Touch updated_at triggers on kept tables
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'fn_touch_updated_at') THEN
    CREATE OR REPLACE TRIGGER trg_payroll_settings_updated_at BEFORE UPDATE ON public.payroll_settings FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_salary_components_updated_at BEFORE UPDATE ON public.salary_components FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_salary_structures_updated_at BEFORE UPDATE ON public.salary_structures FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_emp_salary_assignments_updated_at BEFORE UPDATE ON public.employee_salary_assignments FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_payroll_runs_updated_at BEFORE UPDATE ON public.payroll_runs FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_payroll_run_employees_updated_at BEFORE UPDATE ON public.payroll_run_employees FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_payroll_adjustments_updated_at BEFORE UPDATE ON public.payroll_adjustments FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_employee_loans_updated_at BEFORE UPDATE ON public.employee_loans FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 12. Rewrite seed_default_payroll_data(p_org_id UUID) for Consolidated Schema
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seed_default_payroll_data(p_org_id UUID)
RETURNS void AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_today TEXT := CURRENT_DATE::text;
  v_structure_id UUID;
  v_basic_id UUID;
  v_hra_id UUID;
  v_da_id UUID;
  v_conv_id UUID;
  v_special_id UUID;
  v_pf_ee_id UUID;
  v_esi_ee_id UUID;
  v_pt_id UUID;
  v_tds_id UUID;
  v_lop_id UUID;
  v_advance_id UUID;
  v_pf_er_id UUID;
  v_esi_er_id UUID;
  v_edli_id UUID;
  v_admin_id UUID;
  v_gratuity_id UUID;
  v_default_statutory JSONB;
  v_default_template JSONB;
BEGIN
  -- 12.1 Ensure Payroll Settings Row
  INSERT INTO public.payroll_settings (
    organization_id, financial_year_start_month, pay_cycle, days_basis,
    rounding_rule, round_net_to_whole_rupee, pay_day, lop_from_attendance,
    include_weekly_off_as_paid, currency
  )
  VALUES (
    p_org_id, 4, 'monthly', 'calendar',
    'round_half_up', true, 1, true,
    true, 'INR'
  )
  ON CONFLICT (organization_id) DO NOTHING;

  -- Default Indian Statutory Slabs (PF, ESI, PT) merged non-destructively
  v_default_statutory := jsonb_build_object(
    'PF', jsonb_build_object(
      'id', gen_random_uuid(),
      'organization_id', p_org_id,
      'type', 'PF',
      'effective_from', v_today,
      'effective_to', NULL,
      'created_at', v_now,
      'updated_at', v_now,
      'config', '{
        "ee_rate_percent": 12.0,
        "er_rate_percent": 12.0,
        "wage_ceiling": 15000,
        "eps_rate_percent": 8.33,
        "epf_diff_rate_percent": 3.67,
        "edli_rate_percent": 0.5,
        "admin_rate_percent": 0.5,
        "allow_actual_wage": false,
        "notice": "Standard EPFO rates. Verify before use."
      }'::jsonb
    ),
    'ESI', jsonb_build_object(
      'id', gen_random_uuid(),
      'organization_id', p_org_id,
      'type', 'ESI',
      'effective_from', v_today,
      'effective_to', NULL,
      'created_at', v_now,
      'updated_at', v_now,
      'config', '{
        "ee_rate_percent": 0.75,
        "er_rate_percent": 3.25,
        "wage_ceiling": 21000,
        "round_rule": "round_up_to_next_rupee",
        "notice": "Standard ESIC rates. Verify before use."
      }'::jsonb
    ),
    'PT', jsonb_build_object(
      'id', gen_random_uuid(),
      'organization_id', p_org_id,
      'type', 'PT',
      'effective_from', v_today,
      'effective_to', NULL,
      'created_at', v_now,
      'updated_at', v_now,
      'config', '{
        "states": {
          "Maharashtra": {
            "male_slabs": [
              { "min_gross": 0, "max_gross": 7500, "tax": 0 },
              { "min_gross": 7501, "max_gross": 10000, "tax": 175 },
              { "min_gross": 10001, "max_gross": null, "tax": 200, "february_tax": 300 }
            ],
            "female_slabs": [
              { "min_gross": 0, "max_gross": 25000, "tax": 0 },
              { "min_gross": 25001, "max_gross": null, "tax": 200, "february_tax": 300 }
            ]
          },
          "Karnataka": {
            "slabs": [
              { "min_gross": 0, "max_gross": 14999, "tax": 0 },
              { "min_gross": 15000, "max_gross": null, "tax": 200 }
            ]
          },
          "Default": {
            "slabs": [
              { "min_gross": 0, "max_gross": 15000, "tax": 0 },
              { "min_gross": 15001, "max_gross": null, "tax": 200 }
            ]
          }
        },
        "notice": "State specific PT slabs. Verify with current government notification."
      }'::jsonb
    )
  );

  v_default_template := jsonb_build_array(
    jsonb_build_object(
      'id', gen_random_uuid(),
      'organization_id', p_org_id,
      'name', 'Standard Payslip Template',
      'is_default', true,
      'created_at', v_now,
      'updated_at', v_now,
      'layout', '{
        "header": { "showLogo": true, "companyName": true, "showAddress": true },
        "employeeDetails": { "showPan": true, "showUan": true, "showEsi": true, "showBank": true, "showDoj": true, "showDepartment": true, "showDesignation": true },
        "attendance": { "showPresent": true, "showLop": true, "showHolidays": true, "showWeeklyOffs": true },
        "earnings": { "title": "Earnings", "showArrears": true },
        "deductions": { "title": "Deductions" },
        "contributions": { "title": "Employer Contributions", "show": false },
        "netPay": { "showInWords": true, "currencySymbol": "₹" },
        "footer": { "note": "This is a computer-generated payslip and does not require a signature.", "showSignatory": false }
      }'::jsonb
    )
  );

  UPDATE public.payroll_settings
  SET
    statutory_configs = v_default_statutory || COALESCE(statutory_configs, '{}'::jsonb),
    payslip_templates = CASE
      WHEN jsonb_array_length(COALESCE(payslip_templates, '[]'::jsonb)) = 0 THEN v_default_template
      ELSE payslip_templates
    END
  WHERE organization_id = p_org_id;

  -- 12.2 Default Salary Components
  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'BASIC', 'Basic Salary', 'income', 'percentage', 'CTC', 40.00, NULL,
    true, true, true, true, true, 10
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_basic_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'HRA', 'House Rent Allowance', 'income', 'percentage', 'BASIC', 50.00, NULL,
    true, false, true, true, true, 20
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_hra_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'DA', 'Dearness Allowance', 'income', 'fixed', NULL, 0.00, NULL,
    true, true, true, true, true, 30
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_da_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'CONV', 'Conveyance Allowance', 'income', 'fixed', NULL, 1600.00, NULL,
    true, false, true, true, true, 40
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_conv_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'SPECIAL', 'Special Allowance', 'income', 'formula', NULL, 0.00, 'MAX(0, (CTC / 12) - (BASIC + HRA + DA + CONV + PF_ER + ESI_ER + GRATUITY))',
    true, false, true, true, true, 50
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_special_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PF_EE', 'Provident Fund (Employee)', 'deduction', 'formula', NULL, 0.00, 'ROUND(0.12 * MIN(BASIC + DA, 15000), 2)',
    false, true, false, false, true, 100
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pf_ee_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ESI_EE', 'ESI (Employee)', 'deduction', 'formula', NULL, 0.00, 'IF(GROSS <= 21000, CEIL(0.0075 * GROSS), 0)',
    false, true, false, false, true, 110
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_esi_ee_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PT', 'Professional Tax', 'deduction', 'slab', NULL, 200.00, NULL,
    false, true, false, false, true, 120
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pt_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'TDS', 'Income Tax (TDS)', 'deduction', 'fixed', NULL, 0.00, NULL,
    false, true, false, false, true, 130
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_tds_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'LOP', 'Loss of Pay Deduction', 'deduction', 'attendance_based', NULL, 0.00, NULL,
    false, false, false, false, true, 140
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_lop_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ADVANCE', 'Advance / Loan Recovery', 'deduction', 'fixed', NULL, 0.00, NULL,
    false, false, false, false, true, 150
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_advance_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'PF_ER', 'Provident Fund (Employer)', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.12 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 200
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_pf_er_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'ESI_ER', 'ESI (Employer)', 'contribution', 'formula', NULL, 0.00, 'IF(GROSS <= 21000, CEIL(0.0325 * GROSS), 0)',
    false, true, true, false, false, 210
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_esi_er_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'EDLI', 'EDLI (Employer)', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.005 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 220
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_edli_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'EPF_ADMIN', 'EPF Admin Charges', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.005 * MIN(BASIC + DA, 15000), 2)',
    false, true, true, false, false, 230
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_admin_id;

  INSERT INTO public.salary_components (
    organization_id, code, name, type, calc_type, percentage_of, default_value, formula,
    is_taxable, is_statutory, is_part_of_ctc, is_pro_rata, show_on_payslip, payslip_order
  ) VALUES (
    p_org_id, 'GRATUITY', 'Gratuity Accrual', 'contribution', 'formula', NULL, 0.00, 'ROUND(0.0481 * BASIC, 2)',
    false, true, true, false, false, 240
  ) ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_gratuity_id;

  -- 12.3 Default Salary Structure (+ embedded components JSONB)
  INSERT INTO public.salary_structures (
    organization_id, name, description, is_active, components
  ) VALUES (
    p_org_id,
    'Standard Indian CTC Structure',
    'Standard Indian salary breakdown with PF, ESI, Gratuity and balancing Special Allowance.',
    true,
    '[]'::jsonb
  ) ON CONFLICT (organization_id, name) DO UPDATE SET description = EXCLUDED.description
  RETURNING id INTO v_structure_id;

  IF v_structure_id IS NOT NULL THEN
    UPDATE public.salary_structures
    SET components = jsonb_build_array(
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_basic_id,    'sort_order', 1,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_hra_id,      'sort_order', 2,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_da_id,       'sort_order', 3,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_conv_id,     'sort_order', 4,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_pf_er_id,    'sort_order', 5,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_esi_er_id,   'sort_order', 6,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_edli_id,     'sort_order', 7,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_admin_id,    'sort_order', 8,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_gratuity_id, 'sort_order', 9,  'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_special_id,  'sort_order', 10, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_pf_ee_id,    'sort_order', 11, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_esi_ee_id,   'sort_order', 12, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_pt_id,       'sort_order', 13, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_tds_id,      'sort_order', 14, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_lop_id,      'sort_order', 15, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now),
      jsonb_build_object('id', gen_random_uuid(), 'structure_id', v_structure_id, 'component_id', v_advance_id,  'sort_order', 16, 'override_calc_type', NULL, 'override_value', NULL, 'override_formula', NULL, 'created_at', v_now, 'updated_at', v_now)
    )
    WHERE id = v_structure_id
      AND jsonb_array_length(COALESCE(components, '[]'::jsonb)) = 0;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 13. Drop Obsolete / Consolidated Tables & Dead Legacy Tables (10 Tables)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS public.payroll_sync_logs CASCADE;
DROP TABLE IF EXISTS public.payroll_config CASCADE;
DROP TABLE IF EXISTS public.payroll CASCADE;
DROP TABLE IF EXISTS public.payroll_run_lines CASCADE;
DROP TABLE IF EXISTS public.employee_loan_repayments CASCADE;
DROP TABLE IF EXISTS public.payslips CASCADE;
DROP TABLE IF EXISTS public.payslip_templates CASCADE;
DROP TABLE IF EXISTS public.employee_component_overrides CASCADE;
DROP TABLE IF EXISTS public.salary_structure_components CASCADE;
DROP TABLE IF EXISTS public.statutory_config CASCADE;

DROP TYPE IF EXISTS public.payroll_sync_type;
DROP TYPE IF EXISTS public.payroll_sync_status;

-- Ask PostgREST / Supabase API schema cache to reload immediately
NOTIFY pgrst, 'reload schema';

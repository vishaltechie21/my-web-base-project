-- ============================================================================
-- Migration: 091_payroll_core_schema.sql
-- Description: Core schema for dynamic payroll (settings, components, structures,
--              assignments, overrides, statutory config)
-- ============================================================================

-- 1. Payroll Settings (per-organization configuration)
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payroll_settings_org_unique UNIQUE (organization_id)
);

CREATE INDEX IF NOT EXISTS idx_payroll_settings_org ON public.payroll_settings(organization_id);

-- 2. Salary Components
CREATE TABLE IF NOT EXISTS public.salary_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'deduction', 'contribution')),
  calc_type TEXT NOT NULL CHECK (calc_type IN ('fixed', 'percentage', 'formula', 'attendance_based', 'slab')),
  percentage_of TEXT NULL, -- e.g. 'BASIC', 'GROSS', 'CTC'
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

-- 3. Salary Structures
CREATE TABLE IF NOT EXISTS public.salary_structures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT salary_structures_org_name_key UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_salary_structures_org ON public.salary_structures(organization_id);

-- 4. Salary Structure Components
CREATE TABLE IF NOT EXISTS public.salary_structure_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  structure_id UUID NOT NULL REFERENCES public.salary_structures(id) ON DELETE CASCADE,
  component_id UUID NOT NULL REFERENCES public.salary_components(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  override_calc_type TEXT NULL CHECK (override_calc_type IN ('fixed', 'percentage', 'formula', 'attendance_based', 'slab')),
  override_value NUMERIC(14,2) NULL,
  override_formula TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT salary_structure_comp_unique UNIQUE (structure_id, component_id)
);

CREATE INDEX IF NOT EXISTS idx_salary_struct_comp_struct ON public.salary_structure_components(structure_id);
CREATE INDEX IF NOT EXISTS idx_salary_struct_comp_comp ON public.salary_structure_components(component_id);

-- 5. Employee Salary Assignments (Full revision history, non-overlapping date check)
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_org ON public.employee_salary_assignments(organization_id);
CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_emp ON public.employee_salary_assignments(employee_id);
CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_dates ON public.employee_salary_assignments(employee_id, effective_from, effective_to);

-- Overlap prevention trigger for employee salary assignments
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
      -- Overlap condition:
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

-- 6. Employee Component Overrides
CREATE TABLE IF NOT EXISTS public.employee_component_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.employee_salary_assignments(id) ON DELETE CASCADE,
  component_id UUID NOT NULL REFERENCES public.salary_components(id) ON DELETE CASCADE,
  fixed_value NUMERIC(14,2) NULL,
  percentage NUMERIC(5,2) NULL CHECK (percentage IS NULL OR (percentage >= 0 AND percentage <= 100)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT emp_component_override_unique UNIQUE (assignment_id, component_id)
);

CREATE INDEX IF NOT EXISTS idx_emp_comp_override_assign ON public.employee_component_overrides(assignment_id);

-- 7. Statutory Configuration
CREATE TABLE IF NOT EXISTS public.statutory_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('PF', 'ESI', 'PT', 'LWF', 'TDS')),
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_statutory_config_org_type ON public.statutory_config(organization_id, type);

-- Touch updated_at triggers
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'fn_touch_updated_at') THEN
    CREATE OR REPLACE TRIGGER trg_payroll_settings_updated_at BEFORE UPDATE ON public.payroll_settings FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_salary_components_updated_at BEFORE UPDATE ON public.salary_components FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_salary_structures_updated_at BEFORE UPDATE ON public.salary_structures FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_salary_structure_components_updated_at BEFORE UPDATE ON public.salary_structure_components FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_emp_salary_assignments_updated_at BEFORE UPDATE ON public.employee_salary_assignments FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
    CREATE OR REPLACE TRIGGER trg_statutory_config_updated_at BEFORE UPDATE ON public.statutory_config FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();
  END IF;
END $$;

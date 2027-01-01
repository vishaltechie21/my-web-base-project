-- 092_employee_salary_assignments.sql
-- HRMS: table employee_salary_assignments

BEGIN;

CREATE TABLE IF NOT EXISTS public.employee_salary_assignments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  structure_id uuid NOT NULL,
  ctc_annual numeric(14,2) NOT NULL,
  gross_monthly numeric(14,2),
  effective_from date NOT NULL,
  effective_to date,
  revision_reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  overrides jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT employee_salary_assignments_pkey PRIMARY KEY (id),
  CONSTRAINT employee_salary_assignments_ctc_annual_check CHECK (ctc_annual >= 0),
  CONSTRAINT employee_salary_assignments_gross_monthly_check CHECK (gross_monthly IS NULL OR gross_monthly >= 0),
  CONSTRAINT employee_salary_assignments_check CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CONSTRAINT employee_salary_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT employee_salary_assignments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT employee_salary_assignments_structure_id_fkey FOREIGN KEY (structure_id) REFERENCES public.salary_structures(id) ON DELETE RESTRICT,
  CONSTRAINT employee_salary_assignments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_org ON public.employee_salary_assignments (organization_id);
CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_emp ON public.employee_salary_assignments (employee_id);
CREATE INDEX IF NOT EXISTS idx_emp_salary_assign_dates ON public.employee_salary_assignments (employee_id, effective_from, effective_to);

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

CREATE OR REPLACE TRIGGER trg_emp_salary_assignments_updated_at BEFORE UPDATE ON public.employee_salary_assignments
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();
CREATE OR REPLACE TRIGGER trg_validate_salary_assignment_overlap BEFORE INSERT OR UPDATE ON public.employee_salary_assignments
  FOR EACH ROW EXECUTE FUNCTION public.fn_validate_salary_assignment_overlap();

COMMIT;

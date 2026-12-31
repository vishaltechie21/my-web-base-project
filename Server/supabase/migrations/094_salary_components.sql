-- 094_salary_components.sql
-- HRMS: table salary_components

BEGIN;

CREATE TABLE IF NOT EXISTS public.salary_components (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  type text NOT NULL,
  calc_type text NOT NULL,
  -- e.g. 'BASIC', 'GROSS', 'CTC'
  percentage_of text,
  default_value numeric(14,2) NOT NULL DEFAULT 0.00,
  formula text,
  is_taxable boolean NOT NULL DEFAULT true,
  is_statutory boolean NOT NULL DEFAULT false,
  is_part_of_ctc boolean NOT NULL DEFAULT true,
  is_pro_rata boolean NOT NULL DEFAULT true,
  is_recurring boolean NOT NULL DEFAULT true,
  show_on_payslip boolean NOT NULL DEFAULT true,
  payslip_order integer NOT NULL DEFAULT 0,
  min_value numeric(14,2),
  max_value numeric(14,2),
  effective_from date DEFAULT CURRENT_DATE,
  effective_to date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT salary_components_pkey PRIMARY KEY (id),
  CONSTRAINT salary_components_org_code_key UNIQUE (organization_id, code),
  CONSTRAINT salary_components_type_check CHECK (type IN ('income', 'deduction', 'contribution')),
  CONSTRAINT salary_components_calc_type_check CHECK (calc_type IN ('fixed', 'percentage', 'formula', 'attendance_based', 'slab')),
  CONSTRAINT salary_components_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_salary_components_org ON public.salary_components (organization_id);
CREATE INDEX IF NOT EXISTS idx_salary_components_type ON public.salary_components (type);
CREATE INDEX IF NOT EXISTS idx_salary_components_active ON public.salary_components (is_active);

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

CREATE OR REPLACE TRIGGER trg_salary_components_updated_at BEFORE UPDATE ON public.salary_components
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();
CREATE OR REPLACE TRIGGER trg_prune_deleted_salary_component AFTER DELETE ON public.salary_components
  FOR EACH ROW EXECUTE FUNCTION public.fn_prune_deleted_salary_component();

COMMIT;

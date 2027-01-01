-- 075_employee_kpis.sql
-- HRMS: table employee_kpis

BEGIN;

CREATE TABLE IF NOT EXISTS public.employee_kpis (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kpi_template_id uuid NOT NULL,
  period text NOT NULL,
  target_value numeric(12,2) NOT NULL,
  actual_value numeric(12,2),
  achievement_percentage numeric(5,2) GENERATED ALWAYS AS (CASE WHEN (target_value > 0) THEN ((COALESCE(actual_value, 0) / target_value) * 100) ELSE 0 END) STORED,
  status public.kpi_status NOT NULL DEFAULT 'on_track',
  notes text,
  evaluated_by uuid NOT NULL,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employee_kpis_pkey PRIMARY KEY (id),
  CONSTRAINT employee_kpis_user_id_kpi_template_id_period_key UNIQUE (user_id, kpi_template_id, period),
  CONSTRAINT employee_kpis_evaluated_by_fkey FOREIGN KEY (evaluated_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT employee_kpis_kpi_template_id_fkey FOREIGN KEY (kpi_template_id) REFERENCES public.kpi_templates(id) ON DELETE RESTRICT,
  CONSTRAINT employee_kpis_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_employee_kpis_user_id ON public.employee_kpis (user_id);
CREATE INDEX IF NOT EXISTS idx_employee_kpis_kpi_template_id ON public.employee_kpis (kpi_template_id);
CREATE INDEX IF NOT EXISTS idx_employee_kpis_period ON public.employee_kpis (period);
CREATE INDEX IF NOT EXISTS idx_employee_kpis_status ON public.employee_kpis (status);
CREATE INDEX IF NOT EXISTS idx_employee_kpis_user_period ON public.employee_kpis (user_id, period);

CREATE OR REPLACE TRIGGER trg_employee_kpis_touch_updated_at BEFORE UPDATE ON public.employee_kpis
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

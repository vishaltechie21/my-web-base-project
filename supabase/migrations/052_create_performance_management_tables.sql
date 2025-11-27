-- Create performance management tables for HRMS
-- Includes KPI templates, employee KPIs, appraisals, and appraisal feedback

-- 1) Create kpi_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'kpi_status') THEN
    CREATE TYPE public.kpi_status AS ENUM ('on_track', 'at_risk', 'below_target');
  END IF;
END $$;

-- 2) Create appraisal_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'appraisal_status') THEN
    CREATE TYPE public.appraisal_status AS ENUM ('draft', 'in_progress', 'completed', 'cancelled');
  END IF;
END $$;

-- 3) Create appraisal_feedback_type enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'appraisal_feedback_type') THEN
    CREATE TYPE public.appraisal_feedback_type AS ENUM ('strength', 'improvement_area', 'goal');
  END IF;
END $$;

-- 4) Create kpi_templates table
CREATE TABLE IF NOT EXISTS public.kpi_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NULL,
  category text NULL,
  target_value numeric(12, 2) NULL,
  unit text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5) Create employee_kpis table
CREATE TABLE IF NOT EXISTS public.employee_kpis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kpi_template_id uuid NOT NULL REFERENCES public.kpi_templates(id) ON DELETE RESTRICT,
  period text NOT NULL,
  target_value numeric(12, 2) NOT NULL,
  actual_value numeric(12, 2) NULL,
  achievement_percentage numeric(5, 2) GENERATED ALWAYS AS (
    CASE 
      WHEN target_value > 0 THEN (COALESCE(actual_value, 0) / target_value * 100)
      ELSE 0
    END
  ) STORED,
  status public.kpi_status NOT NULL DEFAULT 'on_track',
  notes text NULL,
  evaluated_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure one KPI record per user per template per period
  UNIQUE(user_id, kpi_template_id, period)
);

-- 6) Create appraisals table
CREATE TABLE IF NOT EXISTS public.appraisals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  appraisal_period text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status public.appraisal_status NOT NULL DEFAULT 'draft',
  overall_rating numeric(3, 2) NULL CHECK (overall_rating >= 1 AND overall_rating <= 5),
  reviewer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reviewed_at timestamptz NULL,
  employee_comments text NULL,
  manager_comments text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure end_date is after start_date
  CONSTRAINT check_appraisal_dates CHECK (end_date >= start_date)
);

-- 7) Create appraisal_feedbacks table
CREATE TABLE IF NOT EXISTS public.appraisal_feedbacks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appraisal_id uuid NOT NULL REFERENCES public.appraisals(id) ON DELETE CASCADE,
  feedback_type public.appraisal_feedback_type NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  added_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8) Create indexes
CREATE INDEX IF NOT EXISTS idx_kpi_templates_organization_id ON public.kpi_templates(organization_id);
CREATE INDEX IF NOT EXISTS idx_kpi_templates_is_active ON public.kpi_templates(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_kpi_templates_category ON public.kpi_templates(category) WHERE category IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_employee_kpis_user_id ON public.employee_kpis(user_id);
CREATE INDEX IF NOT EXISTS idx_employee_kpis_kpi_template_id ON public.employee_kpis(kpi_template_id);
CREATE INDEX IF NOT EXISTS idx_employee_kpis_period ON public.employee_kpis(period);
CREATE INDEX IF NOT EXISTS idx_employee_kpis_status ON public.employee_kpis(status);
CREATE INDEX IF NOT EXISTS idx_employee_kpis_user_period ON public.employee_kpis(user_id, period);

CREATE INDEX IF NOT EXISTS idx_appraisals_user_id ON public.appraisals(user_id);
CREATE INDEX IF NOT EXISTS idx_appraisals_status ON public.appraisals(status);
CREATE INDEX IF NOT EXISTS idx_appraisals_reviewer_id ON public.appraisals(reviewer_id);
CREATE INDEX IF NOT EXISTS idx_appraisals_period ON public.appraisals(appraisal_period);
CREATE INDEX IF NOT EXISTS idx_appraisals_start_date ON public.appraisals(start_date);
CREATE INDEX IF NOT EXISTS idx_appraisals_end_date ON public.appraisals(end_date);

CREATE INDEX IF NOT EXISTS idx_appraisal_feedbacks_appraisal_id ON public.appraisal_feedbacks(appraisal_id);
CREATE INDEX IF NOT EXISTS idx_appraisal_feedbacks_feedback_type ON public.appraisal_feedbacks(feedback_type);
CREATE INDEX IF NOT EXISTS idx_appraisal_feedbacks_added_by ON public.appraisal_feedbacks(added_by);

-- 9) Create updated_at triggers
DROP TRIGGER IF EXISTS trg_kpi_templates_touch_updated_at ON public.kpi_templates;
CREATE TRIGGER trg_kpi_templates_touch_updated_at
BEFORE UPDATE ON public.kpi_templates
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

DROP TRIGGER IF EXISTS trg_employee_kpis_touch_updated_at ON public.employee_kpis;
CREATE TRIGGER trg_employee_kpis_touch_updated_at
BEFORE UPDATE ON public.employee_kpis
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

DROP TRIGGER IF EXISTS trg_appraisals_touch_updated_at ON public.appraisals;
CREATE TRIGGER trg_appraisals_touch_updated_at
BEFORE UPDATE ON public.appraisals
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 10) Add comments
COMMENT ON TABLE public.kpi_templates IS 'KPI template definitions per organization';
COMMENT ON TABLE public.employee_kpis IS 'Employee KPI assignments and tracking';
COMMENT ON TABLE public.appraisals IS 'Employee performance appraisals';
COMMENT ON TABLE public.appraisal_feedbacks IS 'Feedback items within appraisals (strengths, improvements, goals)';
COMMENT ON COLUMN public.employee_kpis.achievement_percentage IS 'Computed column: (actual_value / target_value * 100)';


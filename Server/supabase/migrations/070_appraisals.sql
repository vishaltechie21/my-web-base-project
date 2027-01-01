-- 070_appraisals.sql
-- HRMS: table appraisals

BEGIN;

CREATE TABLE IF NOT EXISTS public.appraisals (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  appraisal_period text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status public.appraisal_status NOT NULL DEFAULT 'draft',
  overall_rating numeric(3,2),
  reviewer_id uuid NOT NULL,
  reviewed_at timestamptz,
  employee_comments text,
  manager_comments text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appraisals_pkey PRIMARY KEY (id),
  CONSTRAINT appraisals_overall_rating_check CHECK (overall_rating >= 1 AND overall_rating <= 5),
  CONSTRAINT check_appraisal_dates CHECK (end_date >= start_date),
  CONSTRAINT appraisals_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT appraisals_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_appraisals_user_id ON public.appraisals (user_id);
CREATE INDEX IF NOT EXISTS idx_appraisals_status ON public.appraisals (status);
CREATE INDEX IF NOT EXISTS idx_appraisals_reviewer_id ON public.appraisals (reviewer_id);
CREATE INDEX IF NOT EXISTS idx_appraisals_period ON public.appraisals (appraisal_period);
CREATE INDEX IF NOT EXISTS idx_appraisals_start_date ON public.appraisals (start_date);
CREATE INDEX IF NOT EXISTS idx_appraisals_end_date ON public.appraisals (end_date);

CREATE OR REPLACE TRIGGER trg_appraisals_touch_updated_at BEFORE UPDATE ON public.appraisals
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

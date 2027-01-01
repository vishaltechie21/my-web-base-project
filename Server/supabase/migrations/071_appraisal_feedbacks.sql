-- 071_appraisal_feedbacks.sql
-- HRMS: table appraisal_feedbacks

BEGIN;

CREATE TABLE IF NOT EXISTS public.appraisal_feedbacks (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  appraisal_id uuid NOT NULL,
  feedback_type public.appraisal_feedback_type NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  added_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appraisal_feedbacks_pkey PRIMARY KEY (id),
  CONSTRAINT appraisal_feedbacks_added_by_fkey FOREIGN KEY (added_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT appraisal_feedbacks_appraisal_id_fkey FOREIGN KEY (appraisal_id) REFERENCES public.appraisals(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_appraisal_feedbacks_appraisal_id ON public.appraisal_feedbacks (appraisal_id);
CREATE INDEX IF NOT EXISTS idx_appraisal_feedbacks_feedback_type ON public.appraisal_feedbacks (feedback_type);
CREATE INDEX IF NOT EXISTS idx_appraisal_feedbacks_added_by ON public.appraisal_feedbacks (added_by);

COMMIT;

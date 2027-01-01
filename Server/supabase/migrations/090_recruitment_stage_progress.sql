-- 090_recruitment_stage_progress.sql
-- HRMS: table recruitment_stage_progress

BEGIN;

CREATE TABLE IF NOT EXISTS public.recruitment_stage_progress (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  recruitment_application_id uuid NOT NULL,
  stage_id uuid NOT NULL,
  -- Status: pending → in_progress → completed → skipped
  status text NOT NULL DEFAULT 'pending',
  notes text,
  completed_at timestamptz,
  completed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recruitment_stage_progress_pkey PRIMARY KEY (id),
  CONSTRAINT recruitment_stage_progress_unique_entry UNIQUE (recruitment_application_id, stage_id),
  CONSTRAINT recruitment_stage_progress_status_check CHECK (status IN ('pending', 'in_progress', 'completed', 'skipped')),
  CONSTRAINT recruitment_stage_progress_app_fkey FOREIGN KEY (recruitment_application_id) REFERENCES public.recruitment_applications(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_stage_progress_stage_fkey FOREIGN KEY (stage_id) REFERENCES public.recruitment_stage_configs(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_stage_progress_completed_by_fkey FOREIGN KEY (completed_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_recruitment_stage_progress_app ON public.recruitment_stage_progress (recruitment_application_id);
CREATE INDEX IF NOT EXISTS idx_recruitment_stage_progress_stage ON public.recruitment_stage_progress (stage_id);

COMMIT;

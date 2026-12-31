-- 089_recruitment_applications.sql
-- HRMS: table recruitment_applications

BEGIN;

CREATE TABLE IF NOT EXISTS public.recruitment_applications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  job_application_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  assigned_hr_id uuid,
  current_stage_id uuid,
  -- Status: in_progress → completed → offer_accepted → onboarded → rejected
  status text NOT NULL DEFAULT 'in_progress',
  date_of_joining date,
  rejection_reason text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT recruitment_applications_pkey PRIMARY KEY (id),
  CONSTRAINT recruitment_applications_unique_job_app UNIQUE (job_application_id),
  CONSTRAINT recruitment_applications_status_check CHECK (status IN ('in_progress', 'completed', 'offer_accepted', 'onboarded', 'rejected')),
  CONSTRAINT recruitment_applications_job_app_fkey FOREIGN KEY (job_application_id) REFERENCES public.job_applications(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_applications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_applications_assigned_hr_id_fkey FOREIGN KEY (assigned_hr_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT recruitment_applications_current_stage_id_fkey FOREIGN KEY (current_stage_id) REFERENCES public.recruitment_stage_configs(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_recruitment_applications_org ON public.recruitment_applications (organization_id);
CREATE INDEX IF NOT EXISTS idx_recruitment_applications_hr ON public.recruitment_applications (assigned_hr_id)
  WHERE assigned_hr_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_recruitment_applications_status ON public.recruitment_applications (status);
CREATE INDEX IF NOT EXISTS idx_recruitment_applications_job_app ON public.recruitment_applications (job_application_id);

CREATE OR REPLACE TRIGGER trg_recruitment_applications_touch_updated_at BEFORE UPDATE ON public.recruitment_applications
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

-- 087_job_applications.sql
-- HRMS: table job_applications

BEGIN;

CREATE TABLE IF NOT EXISTS public.job_applications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  -- Candidate information
  candidate_name text NOT NULL,
  candidate_email text NOT NULL,
  candidate_phone text,
  candidate_resume_url text,
  -- Application metadata
  position_applied text,
  source text NOT NULL DEFAULT 'Career Page',
  web_page text,
  -- Assignment
  assigned_hr_id uuid,
  -- Status workflow: new → telephonic → screening → shortlisted → rejected → on_hold
  status text NOT NULL DEFAULT 'new',
  rejection_reason text,
  notes text,
  -- Timestamps
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  shortlisted_at timestamptz,
  CONSTRAINT job_applications_pkey PRIMARY KEY (id),
  CONSTRAINT job_applications_status_check CHECK (status IN ('new', 'telephonic', 'screening', 'shortlisted', 'rejected', 'on_hold')),
  CONSTRAINT job_applications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT job_applications_assigned_hr_id_fkey FOREIGN KEY (assigned_hr_id) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_job_applications_organization_id ON public.job_applications (organization_id);
CREATE INDEX IF NOT EXISTS idx_job_applications_assigned_hr_id ON public.job_applications (assigned_hr_id)
  WHERE assigned_hr_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_job_applications_status ON public.job_applications (status);
CREATE INDEX IF NOT EXISTS idx_job_applications_candidate_email ON public.job_applications (candidate_email);
CREATE INDEX IF NOT EXISTS idx_job_applications_candidate_phone ON public.job_applications (candidate_phone)
  WHERE candidate_phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_job_applications_created_at ON public.job_applications (created_at DESC);

CREATE OR REPLACE TRIGGER trg_job_applications_touch_updated_at BEFORE UPDATE ON public.job_applications
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

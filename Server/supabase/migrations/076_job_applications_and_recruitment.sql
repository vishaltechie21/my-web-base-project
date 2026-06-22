-- ============================================================
-- Migration 109: Job Applications & Recruitment System
-- ============================================================

-- 1. Job Applications table
CREATE TABLE IF NOT EXISTS public.job_applications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  -- Candidate information
  candidate_name text NOT NULL,
  candidate_email text NOT NULL,
  candidate_phone text NULL,
  candidate_resume_url text NULL,
  -- Application metadata
  position_applied text NULL,
  source text NOT NULL DEFAULT 'Career Page',
  web_page text NULL,
  -- Assignment
  assigned_hr_id uuid NULL,
  -- Status workflow: new → telephonic → screening → shortlisted → rejected → on_hold
  status text NOT NULL DEFAULT 'new',
  rejection_reason text NULL,
  notes text NULL,
  -- Timestamps
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  shortlisted_at timestamptz NULL,

  CONSTRAINT job_applications_pkey PRIMARY KEY (id),
  CONSTRAINT job_applications_organization_id_fkey
    FOREIGN KEY (organization_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT job_applications_assigned_hr_id_fkey
    FOREIGN KEY (assigned_hr_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT job_applications_status_check
    CHECK (status IN ('new', 'telephonic', 'screening', 'shortlisted', 'rejected', 'on_hold'))
) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_job_applications_organization_id
  ON public.job_applications USING btree (organization_id) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_job_applications_assigned_hr_id
  ON public.job_applications USING btree (assigned_hr_id) TABLESPACE pg_default
  WHERE assigned_hr_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_job_applications_status
  ON public.job_applications USING btree (status) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_job_applications_candidate_email
  ON public.job_applications USING btree (candidate_email) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_job_applications_candidate_phone
  ON public.job_applications USING btree (candidate_phone) TABLESPACE pg_default
  WHERE candidate_phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_job_applications_created_at
  ON public.job_applications USING btree (created_at DESC) TABLESPACE pg_default;

-- Auto-update updated_at trigger
CREATE TRIGGER trg_job_applications_touch_updated_at
  BEFORE UPDATE ON public.job_applications
  FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();


-- 2. Recruitment Stage Configs (per-organization, configurable)
CREATE TABLE IF NOT EXISTS public.recruitment_stage_configs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  stage_name text NOT NULL,
  stage_order integer NOT NULL,
  is_mandatory boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT recruitment_stage_configs_pkey PRIMARY KEY (id),
  CONSTRAINT recruitment_stage_configs_organization_id_fkey
    FOREIGN KEY (organization_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_stage_configs_unique_order
    UNIQUE (organization_id, stage_order)
) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_recruitment_stage_configs_org
  ON public.recruitment_stage_configs USING btree (organization_id) TABLESPACE pg_default;


-- 3. Recruitment Applications (promoted from job_applications)
CREATE TABLE IF NOT EXISTS public.recruitment_applications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  job_application_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  assigned_hr_id uuid NULL,
  current_stage_id uuid NULL,
  -- Status: in_progress → completed → offer_accepted → onboarded → rejected
  status text NOT NULL DEFAULT 'in_progress',
  date_of_joining date NULL,
  rejection_reason text NULL,
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,

  CONSTRAINT recruitment_applications_pkey PRIMARY KEY (id),
  CONSTRAINT recruitment_applications_job_app_fkey
    FOREIGN KEY (job_application_id) REFERENCES job_applications(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_applications_organization_id_fkey
    FOREIGN KEY (organization_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_applications_assigned_hr_id_fkey
    FOREIGN KEY (assigned_hr_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT recruitment_applications_current_stage_id_fkey
    FOREIGN KEY (current_stage_id) REFERENCES recruitment_stage_configs(id) ON DELETE SET NULL,
  CONSTRAINT recruitment_applications_status_check
    CHECK (status IN ('in_progress', 'completed', 'offer_accepted', 'onboarded', 'rejected')),
  CONSTRAINT recruitment_applications_unique_job_app
    UNIQUE (job_application_id)
) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_recruitment_applications_org
  ON public.recruitment_applications USING btree (organization_id) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_recruitment_applications_hr
  ON public.recruitment_applications USING btree (assigned_hr_id) TABLESPACE pg_default
  WHERE assigned_hr_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_recruitment_applications_status
  ON public.recruitment_applications USING btree (status) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_recruitment_applications_job_app
  ON public.recruitment_applications USING btree (job_application_id) TABLESPACE pg_default;

CREATE TRIGGER trg_recruitment_applications_touch_updated_at
  BEFORE UPDATE ON public.recruitment_applications
  FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();


-- 4. Recruitment Stage Progress (tracks which stages are done)
CREATE TABLE IF NOT EXISTS public.recruitment_stage_progress (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  recruitment_application_id uuid NOT NULL,
  stage_id uuid NOT NULL,
  -- Status: pending → in_progress → completed → skipped
  status text NOT NULL DEFAULT 'pending',
  notes text NULL,
  completed_at timestamptz NULL,
  completed_by uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT recruitment_stage_progress_pkey PRIMARY KEY (id),
  CONSTRAINT recruitment_stage_progress_app_fkey
    FOREIGN KEY (recruitment_application_id) REFERENCES recruitment_applications(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_stage_progress_stage_fkey
    FOREIGN KEY (stage_id) REFERENCES recruitment_stage_configs(id) ON DELETE CASCADE,
  CONSTRAINT recruitment_stage_progress_completed_by_fkey
    FOREIGN KEY (completed_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT recruitment_stage_progress_status_check
    CHECK (status IN ('pending', 'in_progress', 'completed', 'skipped')),
  CONSTRAINT recruitment_stage_progress_unique_entry
    UNIQUE (recruitment_application_id, stage_id)
) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_recruitment_stage_progress_app
  ON public.recruitment_stage_progress USING btree (recruitment_application_id) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_recruitment_stage_progress_stage
  ON public.recruitment_stage_progress USING btree (stage_id) TABLESPACE pg_default;

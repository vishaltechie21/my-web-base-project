-- Assignment rules: target entity (CRM leads vs recruitment job applications)
ALTER TABLE public.assignment_rules
ADD COLUMN IF NOT EXISTS assignment_target text NOT NULL DEFAULT 'lead';

ALTER TABLE public.assignment_rules
DROP CONSTRAINT IF EXISTS assignment_rules_assignment_target_check;

ALTER TABLE public.assignment_rules
ADD CONSTRAINT assignment_rules_assignment_target_check
CHECK (assignment_target IN ('lead', 'job_application'));

CREATE INDEX IF NOT EXISTS idx_assignment_rules_assignment_target
  ON public.assignment_rules USING btree (assignment_target) TABLESPACE pg_default;

COMMENT ON COLUMN public.assignment_rules.assignment_target IS
  'lead = assign to leads.assigned_to; job_application = assign to job_applications.assigned_hr_id';

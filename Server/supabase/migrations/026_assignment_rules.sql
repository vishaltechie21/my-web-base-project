-- 026_assignment_rules.sql
-- CRM: table assignment_rules

BEGIN;

CREATE TABLE IF NOT EXISTS public.assignment_rules (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  rule_name text NOT NULL,
  description text,
  is_active boolean DEFAULT true,
  is_default boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  assignment_method text NOT NULL DEFAULT 'round_robin',
  project_id uuid,
  assignment_target text NOT NULL DEFAULT 'lead',
  CONSTRAINT assignment_rules_pkey PRIMARY KEY (id),
  CONSTRAINT assignment_rules_organization_id_rule_name_key UNIQUE (organization_id, rule_name),
  CONSTRAINT check_assignment_method CHECK (assignment_method IN ('round_robin', 'load_based', 'performance_based', 'location_based')),
  CONSTRAINT assignment_rules_assignment_target_check CHECK (assignment_target IN ('lead', 'job_application')),
  CONSTRAINT assignment_rules_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT assignment_rules_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_assignment_rules_organization_id ON public.assignment_rules (organization_id);
CREATE INDEX IF NOT EXISTS idx_assignment_rules_is_active ON public.assignment_rules (is_active);
CREATE INDEX IF NOT EXISTS idx_assignment_rules_is_default ON public.assignment_rules (is_default);
CREATE INDEX IF NOT EXISTS idx_assignment_rules_assignment_method ON public.assignment_rules (assignment_method);
CREATE INDEX IF NOT EXISTS idx_assignment_rules_project_id ON public.assignment_rules (project_id);
CREATE INDEX IF NOT EXISTS idx_assignment_rules_assignment_target ON public.assignment_rules (assignment_target);

COMMENT ON COLUMN public.assignment_rules.assignment_target IS 'lead = assign to leads.assigned_to; job_application = assign to job_applications.assigned_hr_id';

COMMIT;

-- 079_employee_onboarding.sql
-- HRMS: table employee_onboarding

BEGIN;

CREATE TABLE IF NOT EXISTS public.employee_onboarding (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  checklist_template_id uuid NOT NULL,
  status public.onboarding_status NOT NULL DEFAULT 'pending',
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  assigned_hr_id uuid NOT NULL,
  progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employee_onboarding_pkey PRIMARY KEY (id),
  CONSTRAINT employee_onboarding_assigned_hr_id_fkey FOREIGN KEY (assigned_hr_id) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT employee_onboarding_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT employee_onboarding_checklist_template_id_fkey FOREIGN KEY (checklist_template_id) REFERENCES public.onboarding_checklists(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_employee_onboarding_status ON public.employee_onboarding (status);
CREATE INDEX IF NOT EXISTS idx_employee_onboarding_assigned_hr_id ON public.employee_onboarding (assigned_hr_id);
CREATE INDEX IF NOT EXISTS idx_employee_onboarding_user_id ON public.employee_onboarding (user_id);
CREATE INDEX IF NOT EXISTS idx_employee_onboarding_checklist_template_id ON public.employee_onboarding (checklist_template_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_onboarding_unique_active_user ON public.employee_onboarding (user_id)
  WHERE status IN ('pending', 'in_progress');

CREATE OR REPLACE TRIGGER trg_employee_onboarding_touch_updated_at BEFORE UPDATE ON public.employee_onboarding
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

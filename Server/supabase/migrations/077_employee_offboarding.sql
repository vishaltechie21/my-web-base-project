-- 077_employee_offboarding.sql
-- HRMS: table employee_offboarding

BEGIN;

CREATE TABLE IF NOT EXISTS public.employee_offboarding (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  checklist_template_id uuid NOT NULL,
  status public.onboarding_status NOT NULL DEFAULT 'pending',
  exit_date timestamptz NOT NULL,
  exit_reason text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  assigned_hr_id uuid NOT NULL,
  progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employee_offboarding_pkey PRIMARY KEY (id),
  CONSTRAINT employee_offboarding_assigned_hr_id_fkey FOREIGN KEY (assigned_hr_id) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT employee_offboarding_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT employee_offboarding_checklist_template_id_fkey FOREIGN KEY (checklist_template_id) REFERENCES public.offboarding_checklists(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_employee_offboarding_status ON public.employee_offboarding (status);
CREATE INDEX IF NOT EXISTS idx_employee_offboarding_assigned_hr_id ON public.employee_offboarding (assigned_hr_id);
CREATE INDEX IF NOT EXISTS idx_employee_offboarding_user_id ON public.employee_offboarding (user_id);
CREATE INDEX IF NOT EXISTS idx_employee_offboarding_checklist_template_id ON public.employee_offboarding (checklist_template_id);

CREATE OR REPLACE TRIGGER trg_employee_offboarding_touch_updated_at BEFORE UPDATE ON public.employee_offboarding
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

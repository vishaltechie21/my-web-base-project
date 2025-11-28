-- Create onboarding and offboarding tables for HRMS
-- Includes checklist templates and employee onboarding/offboarding tracking

-- 1) Create onboarding_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'onboarding_status') THEN
    CREATE TYPE public.onboarding_status AS ENUM ('pending', 'in_progress', 'completed');
  END IF;
END $$;

-- 2) Create onboarding_checklists table
CREATE TABLE IF NOT EXISTS public.onboarding_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3) Create employee_onboarding table
CREATE TABLE IF NOT EXISTS public.employee_onboarding (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  checklist_template_id uuid NOT NULL REFERENCES public.onboarding_checklists(id) ON DELETE RESTRICT,
  status public.onboarding_status NOT NULL DEFAULT 'pending',
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  assigned_hr_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4) Create offboarding_checklists table
CREATE TABLE IF NOT EXISTS public.offboarding_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5) Create employee_offboarding table
CREATE TABLE IF NOT EXISTS public.employee_offboarding (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  checklist_template_id uuid NOT NULL REFERENCES public.offboarding_checklists(id) ON DELETE RESTRICT,
  exit_date date NOT NULL,
  exit_reason text NOT NULL,
  status public.onboarding_status NOT NULL DEFAULT 'pending',
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  assigned_hr_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6) Create indexes
CREATE INDEX IF NOT EXISTS idx_onboarding_checklists_organization_id ON public.onboarding_checklists(organization_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_checklists_is_default ON public.onboarding_checklists(is_default) WHERE is_default = true;

CREATE INDEX IF NOT EXISTS idx_employee_onboarding_user_id ON public.employee_onboarding(user_id);
CREATE INDEX IF NOT EXISTS idx_employee_onboarding_checklist_template_id ON public.employee_onboarding(checklist_template_id);
CREATE INDEX IF NOT EXISTS idx_employee_onboarding_status ON public.employee_onboarding(status);
CREATE INDEX IF NOT EXISTS idx_employee_onboarding_assigned_hr_id ON public.employee_onboarding(assigned_hr_id);
-- Ensure one active onboarding per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_onboarding_unique_active_user ON public.employee_onboarding(user_id) WHERE status IN ('pending', 'in_progress');

CREATE INDEX IF NOT EXISTS idx_offboarding_checklists_organization_id ON public.offboarding_checklists(organization_id);
CREATE INDEX IF NOT EXISTS idx_offboarding_checklists_is_default ON public.offboarding_checklists(is_default) WHERE is_default = true;

CREATE INDEX IF NOT EXISTS idx_employee_offboarding_user_id ON public.employee_offboarding(user_id);
CREATE INDEX IF NOT EXISTS idx_employee_offboarding_checklist_template_id ON public.employee_offboarding(checklist_template_id);
CREATE INDEX IF NOT EXISTS idx_employee_offboarding_status ON public.employee_offboarding(status);
CREATE INDEX IF NOT EXISTS idx_employee_offboarding_exit_date ON public.employee_offboarding(exit_date);
CREATE INDEX IF NOT EXISTS idx_employee_offboarding_assigned_hr_id ON public.employee_offboarding(assigned_hr_id);
-- Ensure one active offboarding per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_offboarding_unique_active_user ON public.employee_offboarding(user_id) WHERE status IN ('pending', 'in_progress');

-- 7) Create updated_at triggers
DROP TRIGGER IF EXISTS trg_onboarding_checklists_touch_updated_at ON public.onboarding_checklists;
CREATE TRIGGER trg_onboarding_checklists_touch_updated_at
BEFORE UPDATE ON public.onboarding_checklists
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

DROP TRIGGER IF EXISTS trg_employee_onboarding_touch_updated_at ON public.employee_onboarding;
CREATE TRIGGER trg_employee_onboarding_touch_updated_at
BEFORE UPDATE ON public.employee_onboarding
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

DROP TRIGGER IF EXISTS trg_offboarding_checklists_touch_updated_at ON public.offboarding_checklists;
CREATE TRIGGER trg_offboarding_checklists_touch_updated_at
BEFORE UPDATE ON public.offboarding_checklists
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

DROP TRIGGER IF EXISTS trg_employee_offboarding_touch_updated_at ON public.employee_offboarding;
CREATE TRIGGER trg_employee_offboarding_touch_updated_at
BEFORE UPDATE ON public.employee_offboarding
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 8) Add comments
COMMENT ON TABLE public.onboarding_checklists IS 'Onboarding checklist templates per organization';
COMMENT ON TABLE public.employee_onboarding IS 'Employee onboarding process tracking';
COMMENT ON TABLE public.offboarding_checklists IS 'Offboarding checklist templates per organization';
COMMENT ON TABLE public.employee_offboarding IS 'Employee offboarding process tracking';
COMMENT ON COLUMN public.onboarding_checklists.items IS 'JSON array of checklist items: [{id, title, description, required, assignee_role}]';
COMMENT ON COLUMN public.offboarding_checklists.items IS 'JSON array of checklist items: [{id, title, description, required, assignee_role}]';
COMMENT ON COLUMN public.employee_onboarding.progress IS 'JSON object tracking completion status of each checklist item: {itemId: {completed: boolean, completed_at: timestamp, completed_by: userId}}';
COMMENT ON COLUMN public.employee_offboarding.progress IS 'JSON object tracking completion status of each checklist item: {itemId: {completed: boolean, completed_at: timestamp, completed_by: userId}}';


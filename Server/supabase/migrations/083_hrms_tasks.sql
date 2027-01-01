-- 083_hrms_tasks.sql
-- HRMS: table hrms_tasks

BEGIN;

CREATE TABLE IF NOT EXISTS public.hrms_tasks (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  assigned_to uuid NOT NULL,
  assigned_by uuid NOT NULL,
  status public.hrms_task_status NOT NULL DEFAULT 'pending',
  priority public.hrms_task_priority NOT NULL DEFAULT 'normal',
  due_date timestamptz NOT NULL,
  completed_at timestamptz,
  completed_by uuid,
  last_updated_at timestamptz,
  last_updated_by uuid,
  update_reminder_hours integer NOT NULL DEFAULT 24,
  performance_impacted boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  status_update_note text,
  attachments jsonb DEFAULT '[]'::jsonb,
  CONSTRAINT hrms_tasks_pkey PRIMARY KEY (id),
  CONSTRAINT check_completed_after_created CHECK (completed_at IS NULL OR completed_at >= created_at),
  CONSTRAINT hrms_tasks_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT hrms_tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hrms_tasks_last_updated_by_fkey FOREIGN KEY (last_updated_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT hrms_tasks_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hrms_tasks_completed_by_fkey FOREIGN KEY (completed_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hrms_tasks_organization_id ON public.hrms_tasks (organization_id);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_assigned_to ON public.hrms_tasks (assigned_to);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_assigned_by ON public.hrms_tasks (assigned_by);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_status ON public.hrms_tasks (status);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_priority ON public.hrms_tasks (priority);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_due_date ON public.hrms_tasks (due_date);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_created_at ON public.hrms_tasks (created_at);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_performance_impacted ON public.hrms_tasks (performance_impacted)
  WHERE performance_impacted = true;
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_assigned_to_status ON public.hrms_tasks (assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_organization_status ON public.hrms_tasks (organization_id, status);

CREATE OR REPLACE TRIGGER trg_hrms_tasks_touch_updated_at BEFORE UPDATE ON public.hrms_tasks
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

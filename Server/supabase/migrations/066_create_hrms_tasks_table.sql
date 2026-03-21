-- Create HRMS task management table
-- Allows admin (organization) and HR to create tasks and assign to employees
-- Tracks task completion and updates for performance evaluation

-- 1) Create hrms_task_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'hrms_task_status') THEN
    CREATE TYPE public.hrms_task_status AS ENUM ('pending', 'in_progress', 'completed', 'overdue', 'cancelled');
  END IF;
END $$;

-- 2) Create hrms_task_priority enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'hrms_task_priority') THEN
    CREATE TYPE public.hrms_task_priority AS ENUM ('low', 'normal', 'high', 'urgent');
  END IF;
END $$;

-- 3) Create hrms_tasks table
CREATE TABLE IF NOT EXISTS public.hrms_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NULL,
  assigned_to uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  status public.hrms_task_status NOT NULL DEFAULT 'pending',
  priority public.hrms_task_priority NOT NULL DEFAULT 'normal',
  due_date timestamptz NOT NULL,
  completed_at timestamptz NULL,
  completed_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  last_updated_at timestamptz NULL,
  last_updated_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  update_reminder_hours integer NOT NULL DEFAULT 24, -- Hours before task is considered not updated
  performance_impacted boolean NOT NULL DEFAULT false, -- True if task affected performance rating
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure completed_at is after created_at
  CONSTRAINT check_completed_after_created CHECK (
    completed_at IS NULL OR completed_at >= created_at
  )
);

-- 4) Create indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_organization_id ON public.hrms_tasks(organization_id);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_assigned_to ON public.hrms_tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_assigned_by ON public.hrms_tasks(assigned_by);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_status ON public.hrms_tasks(status);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_priority ON public.hrms_tasks(priority);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_due_date ON public.hrms_tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_created_at ON public.hrms_tasks(created_at);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_performance_impacted ON public.hrms_tasks(performance_impacted) WHERE performance_impacted = true;
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_assigned_to_status ON public.hrms_tasks(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_hrms_tasks_organization_status ON public.hrms_tasks(organization_id, status);

-- 5) Create updated_at trigger
DROP TRIGGER IF EXISTS trg_hrms_tasks_touch_updated_at ON public.hrms_tasks;
CREATE TRIGGER trg_hrms_tasks_touch_updated_at
BEFORE UPDATE ON public.hrms_tasks
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 6) Add comments
COMMENT ON TABLE public.hrms_tasks IS 'HRMS task management - tasks assigned by admin/organization/hr to employees';
COMMENT ON COLUMN public.hrms_tasks.assigned_to IS 'Employee (agent or manager) who is assigned the task';
COMMENT ON COLUMN public.hrms_tasks.assigned_by IS 'Admin, organization, or HR who created and assigned the task';
COMMENT ON COLUMN public.hrms_tasks.update_reminder_hours IS 'Hours before task is considered not updated (default 24 hours)';
COMMENT ON COLUMN public.hrms_tasks.performance_impacted IS 'True if this task has negatively impacted employee performance rating';
COMMENT ON COLUMN public.hrms_tasks.last_updated_at IS 'Last time the task was updated by the assigned employee';
COMMENT ON COLUMN public.hrms_tasks.last_updated_by IS 'Employee who last updated the task';


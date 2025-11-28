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
  
  -- Ensure assigned_to is an employee (agent or manager)
  CONSTRAINT check_assigned_to_employee CHECK (
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = assigned_to 
      AND role IN ('agent', 'manager')
    )
  ),
  
  -- Ensure assigned_by is admin, organization, or hr
  CONSTRAINT check_assigned_by_authorized CHECK (
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = assigned_by 
      AND role IN ('administrator', 'organization', 'hr')
    )
  ),
  
  -- Ensure completed_at is after created_at
  CONSTRAINT check_completed_after_created CHECK (
    completed_at IS NULL OR completed_at >= created_at
  ),
  
  -- Ensure due_date is in the future when created
  CONSTRAINT check_due_date_future CHECK (
    due_date >= created_at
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

-- 6) Create function to automatically mark tasks as overdue
CREATE OR REPLACE FUNCTION public.fn_mark_overdue_tasks()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.hrms_tasks
  SET 
    status = 'overdue',
    updated_at = now()
  WHERE 
    status IN ('pending', 'in_progress')
    AND due_date < now()
    AND completed_at IS NULL;
END;
$$;

-- 7) Create function to check if task update is overdue
CREATE OR REPLACE FUNCTION public.fn_is_task_update_overdue(
  p_task_id uuid,
  p_reminder_hours integer DEFAULT 24
)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  v_last_updated timestamptz;
  v_due_date timestamptz;
BEGIN
  SELECT last_updated_at, due_date
  INTO v_last_updated, v_due_date
  FROM public.hrms_tasks
  WHERE id = p_task_id;
  
  IF v_last_updated IS NULL THEN
    -- If never updated, check if created_at + reminder_hours has passed
    SELECT created_at + (p_reminder_hours || ' hours')::interval
    INTO v_last_updated
    FROM public.hrms_tasks
    WHERE id = p_task_id;
  END IF;
  
  -- Check if last update + reminder_hours is before now
  RETURN (v_last_updated + (p_reminder_hours || ' hours')::interval) < now()
    AND v_due_date > now() -- Only if task is not yet due
    AND (SELECT status FROM public.hrms_tasks WHERE id = p_task_id) IN ('pending', 'in_progress');
END;
$$;

-- 8) Add comments
COMMENT ON TABLE public.hrms_tasks IS 'HRMS task management - tasks assigned by admin/organization/hr to employees';
COMMENT ON COLUMN public.hrms_tasks.assigned_to IS 'Employee (agent or manager) who is assigned the task';
COMMENT ON COLUMN public.hrms_tasks.assigned_by IS 'Admin, organization, or HR who created and assigned the task';
COMMENT ON COLUMN public.hrms_tasks.update_reminder_hours IS 'Hours before task is considered not updated (default 24 hours)';
COMMENT ON COLUMN public.hrms_tasks.performance_impacted IS 'True if this task has negatively impacted employee performance rating';
COMMENT ON COLUMN public.hrms_tasks.last_updated_at IS 'Last time the task was updated by the assigned employee';
COMMENT ON COLUMN public.hrms_tasks.last_updated_by IS 'Employee who last updated the task';
COMMENT ON FUNCTION public.fn_mark_overdue_tasks() IS 'Automatically marks tasks as overdue when due_date passes';
COMMENT ON FUNCTION public.fn_is_task_update_overdue(uuid, integer) IS 'Checks if task update is overdue based on reminder_hours';


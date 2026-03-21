-- Add status update note column to HRMS tasks
-- Ensures agents and managers can provide context whenever they change status

ALTER TABLE public.hrms_tasks
ADD COLUMN IF NOT EXISTS status_update_note text;

COMMENT ON COLUMN public.hrms_tasks.status_update_note IS 'Most recent note provided when an agent or manager changed the task status';


-- Add task status support to timeline_events table
-- This migration extends the existing timeline_events table to support task management
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Create task_status enum type
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_status') THEN
        CREATE TYPE public.task_status AS ENUM ('open', 'closed');
    END IF;
END$$;

-- Create task_type enum for the three task types
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_type') THEN
        CREATE TYPE public.task_type AS ENUM ('call', 'meeting', 'email');
    END IF;
END$$;

-- Add B-tree index on metadata for task_status for better performance when filtering tasks
CREATE INDEX IF NOT EXISTS idx_timeline_events_task_status 
ON timeline_events USING BTREE ((metadata->>'task_status'))
WHERE event_type = 'task';

-- Add B-tree index on metadata for task_type for better performance when filtering by task type
CREATE INDEX IF NOT EXISTS idx_timeline_events_task_type 
ON timeline_events USING BTREE ((metadata->>'task_type'))
WHERE event_type = 'task';

-- Add composite index for efficient task queries
CREATE INDEX IF NOT EXISTS idx_timeline_events_tasks_composite 
ON timeline_events (lead_id, event_type, (metadata->>'task_status'), (metadata->>'task_type'))
WHERE event_type = 'task';

-- Add index for organization-level task queries
CREATE INDEX IF NOT EXISTS idx_timeline_events_org_tasks 
ON timeline_events (organization_id, event_type, (metadata->>'task_status'))
WHERE event_type = 'task';

-- Add GIN index on metadata JSONB column for general JSONB queries (optional but recommended)
CREATE INDEX IF NOT EXISTS idx_timeline_events_metadata_gin 
ON timeline_events USING GIN (metadata)
WHERE event_type = 'task';

-- Add comments for documentation
COMMENT ON TYPE public.task_status IS 'Status of tasks: open (active), closed (completed)';
COMMENT ON TYPE public.task_type IS 'Type of tasks: call, meeting, email';
COMMENT ON INDEX idx_timeline_events_task_status IS 'B-tree index for filtering tasks by status using metadata';
COMMENT ON INDEX idx_timeline_events_task_type IS 'B-tree index for filtering tasks by type using metadata';
COMMENT ON INDEX idx_timeline_events_tasks_composite IS 'Composite index for efficient task queries by lead, status, and type';
COMMENT ON INDEX idx_timeline_events_org_tasks IS 'Index for organization-level task queries';
COMMENT ON INDEX idx_timeline_events_metadata_gin IS 'GIN index for general JSONB queries on task metadata';

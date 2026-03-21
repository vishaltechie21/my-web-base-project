-- Create employee timeline table without RLS for unrestricted access
-- This migration creates employee_timeline_events table with RLS disabled
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Create employee_timeline_events table
CREATE TABLE IF NOT EXISTS employee_timeline_events (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL CHECK (event_type IN (
        'employee_created',
        'employee_joined',
        'status_change',
        'attendance_checkin',
        'attendance_checkout',
        'attendance_absent',
        'attendance_on_leave',
        'leave_request',
        'leave_approved',
        'leave_rejected',
        'leave_cancelled',
        'kpi_created',
        'kpi_updated',
        'kpi_completed',
        'appraisal_created',
        'appraisal_completed',
        'document_uploaded',
        'document_expired',
        'document_renewed',
        'profile_updated',
        'onboarding_completed',
        'offboarding_initiated',
        'offboarding_completed',
        'assignment',
        'note'
    )),
    event_subtype VARCHAR(50),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    notes TEXT,
    metadata JSONB DEFAULT '{}',
    outcome VARCHAR(50),
    priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    is_private BOOLEAN DEFAULT FALSE,
    duration INTEGER, -- Duration in seconds (for attendance work hours, etc.)
    event_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    organization_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_employee_id ON employee_timeline_events(employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_organization_id ON employee_timeline_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_created_by ON employee_timeline_events(created_by);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_event_date ON employee_timeline_events(event_date DESC);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_event_type ON employee_timeline_events(event_type);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_created_at ON employee_timeline_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_employee_date ON employee_timeline_events(employee_id, event_date DESC);

-- Index for metadata queries (attendance_id, leave_request_id, kpi_id, etc.)
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_metadata_gin ON employee_timeline_events USING GIN (metadata);

-- Ensure employee_created timeline event is generated only once per employee
-- First, remove duplicate employee_created events, keeping only the oldest one per employee
-- This cleanup handles cases where the table already exists with duplicates
DO $$
BEGIN
  -- Delete duplicate employee_created events, keeping the one with the earliest created_at
  DELETE FROM employee_timeline_events
  WHERE id IN (
    SELECT id
    FROM (
      SELECT id,
             ROW_NUMBER() OVER (
               PARTITION BY employee_id 
               ORDER BY created_at ASC, event_date ASC
             ) as rn
      FROM employee_timeline_events
      WHERE event_type = 'employee_created'
    ) t
    WHERE t.rn > 1
  );
EXCEPTION
  WHEN OTHERS THEN
    -- If cleanup fails, continue (table might not have duplicates or might not exist yet)
    NULL;
END $$;

-- Create unique index to prevent duplicate employee_created events per employee
CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_timeline_events_employee_created_unique
ON employee_timeline_events (employee_id)
WHERE event_type = 'employee_created';

-- Explicitly disable RLS on table
ALTER TABLE employee_timeline_events DISABLE ROW LEVEL SECURITY;

-- Grant all permissions to authenticated users
GRANT ALL ON employee_timeline_events TO authenticated;

-- Grant all permissions to service_role
GRANT ALL ON employee_timeline_events TO service_role;

-- Add comments for documentation
COMMENT ON TABLE employee_timeline_events IS 'Employee timeline events table with RLS disabled for unrestricted access - managed via client-side service';
COMMENT ON COLUMN employee_timeline_events.event_type IS 'Type of event: employee_created, employee_joined, attendance_checkin, attendance_checkout, leave_request, kpi_created, appraisal_created, document_uploaded, etc.';
COMMENT ON COLUMN employee_timeline_events.event_subtype IS 'Optional subtype of event for more granular categorization';
COMMENT ON COLUMN employee_timeline_events.metadata IS 'Additional event data stored as JSON (e.g., attendance_id, leave_request_id, kpi_id, document_id)';
COMMENT ON COLUMN employee_timeline_events.notes IS 'Notes or comments attached to this timeline event';
COMMENT ON COLUMN employee_timeline_events.outcome IS 'Result of the event (if applicable)';
COMMENT ON COLUMN employee_timeline_events.priority IS 'Priority level: low, normal, high, urgent';
COMMENT ON COLUMN employee_timeline_events.duration IS 'Duration in seconds for timed events like work hours';
COMMENT ON COLUMN employee_timeline_events.is_private IS 'Whether the event is private';
COMMENT ON COLUMN employee_timeline_events.created_by IS 'User who created this timeline event (null for system-generated events)';
COMMENT ON COLUMN employee_timeline_events.employee_id IS 'The employee/user this timeline event belongs to';


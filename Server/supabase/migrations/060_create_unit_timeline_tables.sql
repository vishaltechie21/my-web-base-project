-- Create unit timeline table without RLS for unrestricted access
-- This migration creates unit_timeline_events table with RLS disabled
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Create unit_timeline_events table
CREATE TABLE IF NOT EXISTS unit_timeline_events (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    plot_id UUID NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL CHECK (event_type IN (
        'unit_created',
        'status_change',
        'hold_assigned',
        'hold_released',
        'hold_expired',
        'sold',
        'price_updated',
        'details_updated',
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
    duration INTEGER, -- Duration in seconds (for hold duration, etc.)
    event_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    organization_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_plot_id ON unit_timeline_events(plot_id);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_organization_id ON unit_timeline_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_created_by ON unit_timeline_events(created_by);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_event_date ON unit_timeline_events(event_date DESC);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_event_type ON unit_timeline_events(event_type);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_created_at ON unit_timeline_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_plot_date ON unit_timeline_events(plot_id, event_date DESC);

-- Index for metadata queries (previous_status, new_status, hold_by, etc.)
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_metadata_gin ON unit_timeline_events USING GIN (metadata);

-- Ensure unit_created timeline event is generated only once per unit
-- First, remove duplicate unit_created events, keeping only the oldest one per unit
-- This cleanup handles cases where the table already exists with duplicates
DO $$
BEGIN
  -- Delete duplicate unit_created events, keeping the one with the earliest created_at
  DELETE FROM unit_timeline_events
  WHERE id IN (
    SELECT id
    FROM (
      SELECT id,
             ROW_NUMBER() OVER (
               PARTITION BY plot_id 
               ORDER BY created_at ASC, event_date ASC
             ) as rn
      FROM unit_timeline_events
      WHERE event_type = 'unit_created'
    ) t
    WHERE t.rn > 1
  );
EXCEPTION
  WHEN OTHERS THEN
    -- If cleanup fails, continue (table might not have duplicates or might not exist yet)
    NULL;
END $$;

-- Create unique index to prevent duplicate unit_created events per unit
CREATE UNIQUE INDEX IF NOT EXISTS idx_unit_timeline_events_unit_created_unique
ON unit_timeline_events (plot_id)
WHERE event_type = 'unit_created';

-- Explicitly disable RLS on table
ALTER TABLE unit_timeline_events DISABLE ROW LEVEL SECURITY;

-- Grant all permissions to authenticated users
GRANT ALL ON unit_timeline_events TO authenticated;

-- Grant all permissions to service_role
GRANT ALL ON unit_timeline_events TO service_role;

-- Add comments for documentation
COMMENT ON TABLE unit_timeline_events IS 'Unit timeline events table with RLS disabled for unrestricted access - managed via client-side service';
COMMENT ON COLUMN unit_timeline_events.event_type IS 'Type of event: unit_created, status_change, hold_assigned, hold_released, hold_expired, sold, price_updated, details_updated, etc.';
COMMENT ON COLUMN unit_timeline_events.event_subtype IS 'Optional subtype of event for more granular categorization';
COMMENT ON COLUMN unit_timeline_events.metadata IS 'Additional event data stored as JSON (e.g., previous_status, new_status, hold_by, previous_hold_by, price_change, etc.)';
COMMENT ON COLUMN unit_timeline_events.notes IS 'Notes or comments attached to this timeline event';
COMMENT ON COLUMN unit_timeline_events.outcome IS 'Result of the event (if applicable)';
COMMENT ON COLUMN unit_timeline_events.priority IS 'Priority level: low, normal, high, urgent';
COMMENT ON COLUMN unit_timeline_events.duration IS 'Duration in seconds for timed events like hold duration';
COMMENT ON COLUMN unit_timeline_events.is_private IS 'Whether the event is private';
COMMENT ON COLUMN unit_timeline_events.created_by IS 'User who created this timeline event (null for system-generated events)';
COMMENT ON COLUMN unit_timeline_events.plot_id IS 'The unit/plot this timeline event belongs to';


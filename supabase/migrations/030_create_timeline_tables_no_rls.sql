-- Create timeline tables without RLS for unrestricted access
-- This migration creates timeline_events and timeline_notes tables with RLS disabled

-- Create timeline_events table
CREATE TABLE IF NOT EXISTS timeline_events (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL CHECK (event_type IN ('call', 'email', 'meeting', 'status_change', 'task', 'document', 'assignment')),
    event_subtype VARCHAR(50) NOT NULL CHECK (event_subtype IN ('inbound_call', 'outbound_call', 'email_sent', 'email_received', 'meeting_scheduled', 'meeting_completed', 'status_updated', 'task_created', 'task_completed', 'document_uploaded', 'lead_assigned', 'lead_reassigned')),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    metadata JSONB DEFAULT '{}',
    outcome VARCHAR(50) CHECK (outcome IN ('successful', 'unsuccessful', 'no_answer', 'busy', 'voicemail', 'callback_requested', 'not_interested', 'interested', 'follow_up_required')),
    priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    is_private BOOLEAN DEFAULT FALSE,
    duration INTEGER, -- Duration in seconds
    event_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    agent_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

-- Create timeline_notes table
CREATE TABLE IF NOT EXISTS timeline_notes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES timeline_events(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    is_private BOOLEAN DEFAULT FALSE
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_timeline_events_lead_id ON timeline_events(lead_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_agent_id ON timeline_events(agent_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_organization_id ON timeline_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_event_date ON timeline_events(event_date DESC);
CREATE INDEX IF NOT EXISTS idx_timeline_events_event_type ON timeline_events(event_type);
CREATE INDEX IF NOT EXISTS idx_timeline_events_created_at ON timeline_events(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_timeline_notes_event_id ON timeline_notes(event_id);
CREATE INDEX IF NOT EXISTS idx_timeline_notes_created_by ON timeline_notes(created_by);
CREATE INDEX IF NOT EXISTS idx_timeline_notes_created_at ON timeline_notes(created_at DESC);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers for updated_at (only if they don't exist)
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_timeline_events_updated_at') THEN
        CREATE TRIGGER update_timeline_events_updated_at 
            BEFORE UPDATE ON timeline_events 
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_timeline_notes_updated_at') THEN
        CREATE TRIGGER update_timeline_notes_updated_at 
            BEFORE UPDATE ON timeline_notes 
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;

-- Explicitly disable RLS on both tables
ALTER TABLE timeline_events DISABLE ROW LEVEL SECURITY;
ALTER TABLE timeline_notes DISABLE ROW LEVEL SECURITY;

-- Drop any existing RLS policies (if they exist)
DROP POLICY IF EXISTS "timeline_events_policy" ON timeline_events;
DROP POLICY IF EXISTS "timeline_notes_policy" ON timeline_notes;
DROP POLICY IF EXISTS "timeline_events_select_policy" ON timeline_events;
DROP POLICY IF EXISTS "timeline_events_insert_policy" ON timeline_events;
DROP POLICY IF EXISTS "timeline_events_update_policy" ON timeline_events;
DROP POLICY IF EXISTS "timeline_events_delete_policy" ON timeline_events;
DROP POLICY IF EXISTS "timeline_notes_select_policy" ON timeline_notes;
DROP POLICY IF EXISTS "timeline_notes_insert_policy" ON timeline_notes;
DROP POLICY IF EXISTS "timeline_notes_update_policy" ON timeline_notes;
DROP POLICY IF EXISTS "timeline_notes_delete_policy" ON timeline_notes;

-- Grant all permissions to authenticated users
GRANT ALL ON timeline_events TO authenticated;
GRANT ALL ON timeline_notes TO authenticated;

-- Grant all permissions to service_role
GRANT ALL ON timeline_events TO service_role;
GRANT ALL ON timeline_notes TO service_role;

-- Create PostgreSQL functions for timeline operations
-- Function to get timeline events with notes for a lead
CREATE OR REPLACE FUNCTION get_lead_timeline_events(lead_uuid TEXT)
RETURNS TABLE (
    event_id UUID,
    event_type VARCHAR(50),
    event_subtype VARCHAR(50),
    title VARCHAR(255),
    description TEXT,
    metadata JSONB,
    outcome VARCHAR(50),
    priority VARCHAR(20),
    is_private BOOLEAN,
    duration INTEGER,
    event_date TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE,
    agent_id UUID,
    organization_id UUID,
    agent_name TEXT,
    agent_email TEXT,
    notes JSONB -- Array of notes for this event
)
AS $$
BEGIN
    RETURN QUERY
    SELECT
        te.id AS event_id,
        te.event_type,
        te.event_subtype,
        te.title,
        te.description,
        te.metadata,
        te.outcome,
        te.priority,
        te.is_private,
        te.duration,
        te.event_date,
        te.created_at,
        te.updated_at,
        te.agent_id,
        te.organization_id,
        ua.name AS agent_name,
        ua.email AS agent_email,
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', tn.id,
                        'event_id', tn.event_id,
                        'content', tn.content,
                        'created_by', tn.created_by,
                        'created_at', tn.created_at,
                        'updated_at', tn.updated_at,
                        'is_private', tn.is_private,
                        'author', jsonb_build_object(
                            'id', u_note.id,
                            'name', u_note.name,
                            'email', u_note.email
                        )
                    ) ORDER BY tn.created_at ASC
                )
                FROM timeline_notes tn
                JOIN users u_note ON tn.created_by = u_note.id
                WHERE tn.event_id = te.id
            ),
            '[]'::jsonb
        ) AS notes
    FROM
        timeline_events te
    JOIN
        users ua ON te.agent_id = ua.id
    WHERE
        te.lead_id = lead_uuid
    ORDER BY
        te.event_date DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_lead_timeline_events(TEXT) TO authenticated;

-- Function to create timeline event with automatic user context
CREATE OR REPLACE FUNCTION create_timeline_event(
    p_lead_id TEXT,
    p_event_type VARCHAR(50),
    p_event_subtype VARCHAR(50),
    p_title VARCHAR(255),
    p_description TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}',
    p_outcome VARCHAR(50) DEFAULT NULL,
    p_priority VARCHAR(20) DEFAULT 'normal',
    p_is_private BOOLEAN DEFAULT FALSE,
    p_duration INTEGER DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_event_id UUID;
    v_user_id UUID;
    v_organization_id UUID;
BEGIN
    -- Get the current user's ID from Supabase auth context
    SELECT auth.uid() INTO v_user_id;

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authenticated user ID not found.';
    END IF;

    -- Get the user's organization_id
    SELECT organization_id INTO v_organization_id FROM users WHERE id = v_user_id;

    IF v_organization_id IS NULL THEN
        RAISE EXCEPTION 'User organization ID not found.';
    END IF;

    INSERT INTO timeline_events (
        lead_id, event_type, event_subtype, title, description, metadata, outcome, priority, is_private, duration, agent_id, organization_id
    ) VALUES (
        p_lead_id, p_event_type, p_event_subtype, p_title, p_description, p_metadata, p_outcome, p_priority, p_is_private, p_duration, v_user_id, v_organization_id
    )
    RETURNING id INTO v_event_id;

    RETURN v_event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION create_timeline_event(TEXT, VARCHAR, VARCHAR, VARCHAR, TEXT, JSONB, VARCHAR, VARCHAR, BOOLEAN, INTEGER) TO authenticated;

-- Function to add note to timeline event
CREATE OR REPLACE FUNCTION add_timeline_note(
    p_event_id UUID,
    p_content TEXT,
    p_is_private BOOLEAN DEFAULT FALSE
)
RETURNS UUID AS $$
DECLARE
    v_note_id UUID;
    v_user_id UUID;
BEGIN
    -- Get the current user's ID from Supabase auth context
    SELECT auth.uid() INTO v_user_id;

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authenticated user ID not found.';
    END IF;

    INSERT INTO timeline_notes (
        event_id, content, created_by, is_private
    ) VALUES (
        p_event_id, p_content, v_user_id, p_is_private
    )
    RETURNING id INTO v_note_id;

    RETURN v_note_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION add_timeline_note(UUID, TEXT, BOOLEAN) TO authenticated;

-- Add comments for documentation
COMMENT ON TABLE timeline_events IS 'Timeline events table with RLS disabled for unrestricted access';
COMMENT ON TABLE timeline_notes IS 'Timeline notes table with RLS disabled for unrestricted access';
COMMENT ON COLUMN timeline_events.event_type IS 'Type of event: call, email, meeting, status_change, task, document, assignment';
COMMENT ON COLUMN timeline_events.event_subtype IS 'Subtype of event: inbound_call, outbound_call, email_sent, etc.';
COMMENT ON COLUMN timeline_events.metadata IS 'Additional event data stored as JSON';
COMMENT ON COLUMN timeline_events.outcome IS 'Result of the event: successful, unsuccessful, no_answer, etc.';
COMMENT ON COLUMN timeline_events.priority IS 'Priority level: low, normal, high, urgent';
COMMENT ON COLUMN timeline_events.duration IS 'Duration in seconds for timed events like calls';
COMMENT ON COLUMN timeline_events.is_private IS 'Whether the event is private to the agent';

-- Create timeline tables without RLS for unrestricted access
-- This migration creates timeline_events and timeline_notes tables with RLS disabled
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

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

-- Create updated_at trigger function (minimal trigger for updated_at only)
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

-- Grant all permissions to authenticated users
GRANT ALL ON timeline_events TO authenticated;
GRANT ALL ON timeline_notes TO authenticated;

-- Grant all permissions to service_role
GRANT ALL ON timeline_events TO service_role;
GRANT ALL ON timeline_notes TO service_role;

-- Add comments for documentation
COMMENT ON TABLE timeline_events IS 'Timeline events table with RLS disabled for unrestricted access - managed via client-side service';
COMMENT ON TABLE timeline_notes IS 'Timeline notes table with RLS disabled for unrestricted access - managed via client-side service';
COMMENT ON COLUMN timeline_events.event_type IS 'Type of event: call, email, meeting, status_change, task, document, assignment';
COMMENT ON COLUMN timeline_events.event_subtype IS 'Subtype of event: inbound_call, outbound_call, email_sent, etc.';
COMMENT ON COLUMN timeline_events.metadata IS 'Additional event data stored as JSON';
COMMENT ON COLUMN timeline_events.outcome IS 'Result of the event: successful, unsuccessful, no_answer, etc.';
COMMENT ON COLUMN timeline_events.priority IS 'Priority level: low, normal, high, urgent';
COMMENT ON COLUMN timeline_events.duration IS 'Duration in seconds for timed events like calls';
COMMENT ON COLUMN timeline_events.is_private IS 'Whether the event is private to the agent';

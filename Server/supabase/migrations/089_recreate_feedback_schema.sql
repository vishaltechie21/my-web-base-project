-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Safely drop existing objects to ensure a clean slate (in case 089 partially ran)
DROP TABLE IF EXISTS feedback CASCADE;
DROP TYPE IF EXISTS feedback_type CASCADE;
DROP TYPE IF EXISTS feedback_priority CASCADE;
DROP TYPE IF EXISTS feedback_status CASCADE;
DROP TYPE IF EXISTS feedback_recipient_type CASCADE;

-- Create Enum Types
DO $$ BEGIN
    CREATE TYPE feedback_type AS ENUM ('complaint', 'suggestion', 'appreciation', 'issue');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE feedback_priority AS ENUM ('low', 'medium', 'high');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE feedback_status AS ENUM ('new', 'in_progress', 'waiting', 'resolved', 'closed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE feedback_recipient_type AS ENUM ('hr', 'manager', 'organization', 'individual');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create Feedback Table
-- Consolidating messages and attachments into JSONB columns to use a single table
CREATE TABLE IF NOT EXISTS feedback (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  -- Use public.users to ensure referential integrity with the application's user profiles
  sender_id UUID NOT NULL REFERENCES public.users(id),
  recipient_type feedback_recipient_type NOT NULL,
  recipient_id UUID REFERENCES public.users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  type feedback_type NOT NULL,
  priority feedback_priority NOT NULL DEFAULT 'medium',
  status feedback_status NOT NULL DEFAULT 'new',
  is_anonymous BOOLEAN DEFAULT FALSE,
  
  -- Attachments for the main feedback
  -- Structure: [{ "file_url": "...", "file_name": "...", "file_type": "..." }]
  attachments JSONB DEFAULT '[]'::jsonb,

  -- Chat messages thread
  -- Structure: [{ "id": "uuid", "sender_id": "uuid", "content": "...", "is_internal": boolean, "created_at": "...", "attachments": [] }]
  messages JSONB DEFAULT '[]'::jsonb,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_feedback_org_id ON feedback(organization_id);
CREATE INDEX IF NOT EXISTS idx_feedback_sender_id ON feedback(sender_id);
CREATE INDEX IF NOT EXISTS idx_feedback_recipient_id ON feedback(recipient_id);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status);

-- RLS Policies
-- Even if RLS is false globally, enabling it on the table is standard for Supabase tables often, 
-- but per user rules "supabase: rls: false", we will SKIP enabling RLS enforcement on this table 
-- to match the project's engineering guidelines.
-- ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;


-- for the document table
ALTER TABLE hrms_tasks ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb;

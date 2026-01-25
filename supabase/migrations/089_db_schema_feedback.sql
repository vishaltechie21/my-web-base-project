-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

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
  sender_id UUID NOT NULL REFERENCES auth.users(id),
  recipient_type feedback_recipient_type NOT NULL,
  recipient_id UUID REFERENCES auth.users(id),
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
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

-- Note: Since messages are inside the JSONB column, RLS on the main table controls access to messages too.
-- 1. Employees can view their own feedback
-- 2. Managers/HR/Admin can view based on recipient logic

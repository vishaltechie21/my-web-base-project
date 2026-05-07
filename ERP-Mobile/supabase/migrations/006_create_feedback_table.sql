-- Recreating feedback schema based on Maxpine CRM Migration 089
-- and adding mobile-specific extensions

-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create Enum Types matching CRM
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'feedback_type') THEN
        CREATE TYPE feedback_type AS ENUM ('complaint', 'suggestion', 'appreciation', 'issue');
    END IF;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'feedback_priority') THEN
        CREATE TYPE feedback_priority AS ENUM ('low', 'medium', 'high');
    END IF;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'feedback_status') THEN
        CREATE TYPE feedback_status AS ENUM ('new', 'in_progress', 'waiting', 'resolved', 'closed');
    END IF;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'feedback_recipient_type') THEN
        CREATE TYPE feedback_recipient_type AS ENUM ('hr', 'manager', 'organization', 'individual');
    END IF;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create Feedback Table (matching CRM 089)
CREATE TABLE IF NOT EXISTS feedback (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID, -- Optional in mobile if not set
  sender_id UUID NOT NULL,
  recipient_type feedback_recipient_type NOT NULL DEFAULT 'organization',
  recipient_id UUID,
  title TEXT,
  description TEXT NOT NULL,
  type feedback_type NOT NULL DEFAULT 'suggestion',
  priority feedback_priority NOT NULL DEFAULT 'medium',
  status feedback_status NOT NULL DEFAULT 'new',
  is_anonymous BOOLEAN DEFAULT FALSE,
  attachments JSONB DEFAULT '[]'::jsonb,
  messages JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ALTER queries to add mobile-specific columns (Rating and Sender Type)
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS rating INTEGER CHECK (rating >= 1 AND rating <= 5);
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS sender_type TEXT DEFAULT 'client'; -- 'user' or 'client'

-- Indexes
CREATE INDEX IF NOT EXISTS idx_feedback_sender_id ON feedback(sender_id);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status);
CREATE INDEX IF NOT EXISTS idx_feedback_type ON feedback(type);

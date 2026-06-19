-- Add last_activity_at column to user_sessions table for inactivity tracking
-- Migration: 073_add_last_activity_to_sessions.sql

ALTER TABLE user_sessions 
ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ DEFAULT NOW();

-- Create index for better query performance on inactivity checks
CREATE INDEX IF NOT EXISTS idx_user_sessions_last_activity 
ON user_sessions(last_activity_at, is_active);

-- Update existing active sessions to set last_activity_at to login_at
UPDATE user_sessions 
SET last_activity_at = login_at 
WHERE last_activity_at IS NULL AND is_active = true;

-- Add comment for documentation
COMMENT ON COLUMN user_sessions.last_activity_at IS 'Timestamp of the last user activity (API request, mouse move, click, etc.). Used for inactivity-based session expiration.';

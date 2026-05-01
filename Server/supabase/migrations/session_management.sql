-- Session Management for Maxpine CRM
-- Run this SQL in your Supabase SQL Editor to create the user_sessions table

-- Create user_sessions table
CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_token TEXT,
  ip_address TEXT,
  browser TEXT,
  device TEXT,
  os TEXT,
  location_city TEXT,
  location_country TEXT,
  is_active BOOLEAN DEFAULT true,
  login_at TIMESTAMPTZ DEFAULT now(),
  logout_at TIMESTAMPTZ,
  active_duration NUMERIC,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_is_active ON user_sessions(is_active);
CREATE INDEX IF NOT EXISTS idx_user_sessions_session_token ON user_sessions(session_token);

-- Enable Row Level Security
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Users can view own sessions" ON user_sessions;
DROP POLICY IF EXISTS "Users can update own sessions" ON user_sessions;
DROP POLICY IF EXISTS "Service role full access" ON user_sessions;
DROP POLICY IF EXISTS "Admins can view all sessions" ON user_sessions;
DROP POLICY IF EXISTS "Admins can revoke sessions" ON user_sessions;

-- Policy: Users can view their own sessions
CREATE POLICY "Users can view own sessions" ON user_sessions
  FOR SELECT USING (auth.uid() = user_id);

-- Policy: Users can update their own sessions (for logout)
CREATE POLICY "Users can update own sessions" ON user_sessions
  FOR UPDATE USING (auth.uid() = user_id);

-- Policy: Administrator can view all sessions
CREATE POLICY "Administrator can view all sessions" ON user_sessions
  FOR SELECT USING (
    auth.role() = 'administrator' OR
    auth.uid() = user_id
  );

-- Policy: Administrator can revoke any session
CREATE POLICY "Administrator can revoke sessions" ON user_sessions
  FOR UPDATE USING (
    auth.role() = 'administrator'
  );

-- Function to revoke a session (used by admin)
CREATE OR REPLACE FUNCTION revoke_user_session(p_session_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  v_user_id UUID;
  v_login_at TIMESTAMPTZ;
BEGIN
  -- Get session info
  SELECT user_id, login_at INTO v_user_id, v_login_at
  FROM user_sessions
  WHERE id = p_session_id;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  -- Calculate active duration
  UPDATE user_sessions
  SET
    is_active = FALSE,
    logout_at = now(),
    active_duration = EXTRACT(EPOCH FROM (now() - v_login_at)) / 3600
  WHERE id = p_session_id;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to revoke all sessions for a user (used by admin)
CREATE OR REPLACE FUNCTION revoke_all_user_sessions(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  -- Count active sessions before revoking
  SELECT COUNT(*) INTO v_count
  FROM user_sessions
  WHERE user_id = p_user_id AND is_active = TRUE;

  -- Revoke all active sessions
  UPDATE user_sessions
  SET
    is_active = FALSE,
    logout_at = now()
  WHERE user_id = p_user_id AND is_active = TRUE;

  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
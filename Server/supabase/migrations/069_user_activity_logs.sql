-- User Activity Logs for Maxpine CRM
-- Create user_activity_logs table

CREATE TABLE IF NOT EXISTS user_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES user_sessions(id) ON DELETE SET NULL,
  activity_type TEXT NOT NULL, -- 'page_view', 'action', 'login', 'logout', 'error'
  activity_name TEXT NOT NULL, -- e.g., 'view_dashboard', 'create_lead'
  details JSONB DEFAULT '{}'::jsonb,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON user_activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_session_id ON user_activity_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON user_activity_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_activity_logs_type ON user_activity_logs(activity_type);

-- Enable Row Level Security
ALTER TABLE user_activity_logs ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Users can view own logs" ON user_activity_logs;
DROP POLICY IF EXISTS "Admins can view all logs" ON user_activity_logs;
DROP POLICY IF EXISTS "Service role full access" ON user_activity_logs;
DROP POLICY IF EXISTS "Anyone can insert logs" ON user_activity_logs;

-- Policy: Users can view their own activity logs
CREATE POLICY "Users can view own logs" ON user_activity_logs
  FOR SELECT USING (auth.uid() = user_id);

-- Policy: Administrator can view all activity logs
CREATE POLICY "Admins can view all logs" ON user_activity_logs
  FOR SELECT USING (
    auth.role() = 'administrator' OR
    auth.uid() = user_id
  );

-- Policy: Allow insertion of logs for authenticated users
CREATE POLICY "Anyone can insert logs" ON user_activity_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Add preferences column to users table
-- This column stores user preferences for notifications and theme settings

ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{
  "notifications": {
    "push_desktop": true,
    "push_website": true,
    "email": true
  },
  "theme": {
    "dark_mode": false
  }
}'::jsonb;

-- Add comment to document the preferences column structure
COMMENT ON COLUMN public.users.preferences IS 'User preferences including notification settings and theme preferences';

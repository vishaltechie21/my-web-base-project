-- Add platform-specific extension columns to users table
-- This allows agents to have different intercom numbers on different platforms
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS callerdesk_extension text,
ADD COLUMN IF NOT EXISTS tata_extension text;

-- Add indexes for faster matching
CREATE INDEX IF NOT EXISTS idx_users_callerdesk_extension ON public.users(callerdesk_extension);
CREATE INDEX IF NOT EXISTS idx_users_tata_extension ON public.users(tata_extension);

-- Add comments for documentation
COMMENT ON COLUMN public.users.callerdesk_extension IS 'Agent extension/intercom number in CallerDesk';
COMMENT ON COLUMN public.users.tata_extension IS 'Agent extension/intercom number in Tata Tele (Smartflo)';

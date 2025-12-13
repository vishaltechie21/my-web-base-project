-- Add webhook metadata column to store all Tata Tele webhook payload data
-- This migration adds a JSONB column to store complete webhook payload for future reference

-- Add webhook_metadata column to call_logs table
ALTER TABLE public.call_logs 
ADD COLUMN IF NOT EXISTS webhook_metadata jsonb;

-- Add comment for documentation
COMMENT ON COLUMN public.call_logs.webhook_metadata IS 'Complete webhook payload data from Tata Tele for reference and future use';

-- Create index for JSONB queries (optional, for performance)
CREATE INDEX IF NOT EXISTS idx_call_logs_webhook_metadata ON public.call_logs USING gin (webhook_metadata);

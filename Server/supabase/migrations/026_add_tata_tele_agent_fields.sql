-- Add Tata Tele agent information fields to call_logs table
-- This migration adds fields to store Tata Tele agent data separately from CRM agent data

-- Add Tata Tele agent fields to call_logs table
ALTER TABLE public.call_logs 
ADD COLUMN IF NOT EXISTS tata_agent_id text,
ADD COLUMN IF NOT EXISTS tata_agent_name text,
ADD COLUMN IF NOT EXISTS tata_agent_number text;

-- Add comments to clarify the difference between CRM and Tata Tele agents
COMMENT ON COLUMN public.call_logs.agent_id IS 'CRM agent ID (references users.id)';
COMMENT ON COLUMN public.call_logs.tata_agent_id IS 'Tata Tele agent ID';
COMMENT ON COLUMN public.call_logs.tata_agent_name IS 'Tata Tele agent name';
COMMENT ON COLUMN public.call_logs.tata_agent_number IS 'Tata Tele agent phone number';

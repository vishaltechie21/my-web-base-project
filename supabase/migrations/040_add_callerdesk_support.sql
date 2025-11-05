-- Add CallerDesk Support to Existing Tables
-- This migration adds CallerDesk support to the unified calling platform table
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- 1. Add calling_platform column to distinguish between Tata Tele and CallerDesk
ALTER TABLE public.organization_tata_tele_config 
ADD COLUMN IF NOT EXISTS calling_platform text DEFAULT 'tata_tele' 
CHECK (calling_platform IN ('tata_tele', 'callerdesk'));

-- 2. Add CallerDesk-specific columns to the unified table
ALTER TABLE public.organization_tata_tele_config 
ADD COLUMN IF NOT EXISTS integration_key text;

ALTER TABLE public.organization_tata_tele_config 
ADD COLUMN IF NOT EXISTS login_id text;

-- 3. Update existing records to set calling_platform = 'tata_tele' (backward compatibility)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.organization_tata_tele_config WHERE calling_platform IS NULL) THEN
    UPDATE public.organization_tata_tele_config 
    SET calling_platform = 'tata_tele' 
    WHERE calling_platform IS NULL;
  END IF;
END $$;

-- 4. Add calling_platform column to call_logs table
ALTER TABLE public.call_logs 
ADD COLUMN IF NOT EXISTS calling_platform text DEFAULT 'tata_tele' 
CHECK (calling_platform IN ('tata_tele', 'callerdesk'));

-- 5. Add Tata Tele agent fields to call_logs table (if they don't exist)
ALTER TABLE public.call_logs 
ADD COLUMN IF NOT EXISTS tata_agent_id text;

ALTER TABLE public.call_logs 
ADD COLUMN IF NOT EXISTS tata_agent_name text;

ALTER TABLE public.call_logs 
ADD COLUMN IF NOT EXISTS tata_agent_number text;

-- 6. Update existing call_logs records to set calling_platform = 'tata_tele' (backward compatibility)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.call_logs WHERE calling_platform IS NULL) THEN
    UPDATE public.call_logs 
    SET calling_platform = 'tata_tele' 
    WHERE calling_platform IS NULL;
  END IF;
END $$;

-- 7. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_organization_tata_tele_config_platform 
ON public.organization_tata_tele_config(calling_platform);

CREATE INDEX IF NOT EXISTS idx_call_logs_calling_platform 
ON public.call_logs(calling_platform);

-- 8. Add comments for documentation
COMMENT ON COLUMN public.organization_tata_tele_config.calling_platform IS 'Calling platform type: tata_tele or callerdesk';
COMMENT ON COLUMN public.organization_tata_tele_config.integration_key IS 'CallerDesk Integration key (CallerDesk platform only)';
COMMENT ON COLUMN public.organization_tata_tele_config.login_id IS 'CallerDesk Login ID (CallerDesk platform only)';
COMMENT ON COLUMN public.call_logs.calling_platform IS 'Calling platform used: tata_tele or callerdesk';
COMMENT ON COLUMN public.call_logs.tata_agent_id IS 'Tata Tele agent ID';
COMMENT ON COLUMN public.call_logs.tata_agent_name IS 'Tata Tele agent name';
COMMENT ON COLUMN public.call_logs.tata_agent_number IS 'Tata Tele agent phone number';


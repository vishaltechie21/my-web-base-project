-- Tata Tele Smartflo Integration Migration
-- This migration adds basic Tata Tele integration support for call management
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- 1. Organization Tata Tele Configuration Table
CREATE TABLE IF NOT EXISTS public.organization_tata_tele_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  smartflo_api_key text NOT NULL,
  smartflo_api_secret text NOT NULL,
  smartflo_account_id text NOT NULL,
  smartflo_phone_number text NOT NULL, -- The advertised number
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(organization_id)
);

-- 2. Call Logs Table
CREATE TABLE IF NOT EXISTS public.call_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id),
  lead_id text REFERENCES public.leads(id),
  agent_id uuid REFERENCES public.users(id),
  smartflo_call_id text NOT NULL,
  call_type text NOT NULL CHECK (call_type IN ('inbound', 'outbound')),
  caller_number text,
  called_number text,
  call_status text NOT NULL CHECK (call_status IN ('initiated', 'ringing', 'answered', 'completed', 'failed', 'busy', 'no_answer', 'missed')),
  call_duration integer DEFAULT 0, -- in seconds
  call_start_time timestamptz,
  call_end_time timestamptz,
  recording_url text,
  call_outcome text CHECK (call_outcome IN ('interested', 'not_interested', 'callback_requested', 'wrong_number', 'no_response', 'other')),
  notes text,
  created_at timestamptz DEFAULT now()
);

-- 3. Add agent availability fields to existing users table
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_available_for_calls boolean DEFAULT false;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_seen timestamptz DEFAULT now();
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS current_call_id text;

-- 4. Add call tracking fields to leads table
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS advertised_phone_number text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS call_count integer DEFAULT 0;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS last_call_time timestamptz;

-- 5. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_organization_tata_tele_config_org_id ON public.organization_tata_tele_config(organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_tata_tele_config_is_active ON public.organization_tata_tele_config(is_active);
CREATE INDEX IF NOT EXISTS idx_organization_tata_tele_config_phone ON public.organization_tata_tele_config(smartflo_phone_number);

CREATE INDEX IF NOT EXISTS idx_call_logs_organization_id ON public.call_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_agent_id ON public.call_logs(agent_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_lead_id ON public.call_logs(lead_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_call_status ON public.call_logs(call_status);
CREATE INDEX IF NOT EXISTS idx_call_logs_call_type ON public.call_logs(call_type);
CREATE INDEX IF NOT EXISTS idx_call_logs_created_at ON public.call_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_call_logs_smartflo_call_id ON public.call_logs(smartflo_call_id);

CREATE INDEX IF NOT EXISTS idx_users_is_available_for_calls ON public.users(is_available_for_calls);
CREATE INDEX IF NOT EXISTS idx_users_current_call_id ON public.users(current_call_id);
CREATE INDEX IF NOT EXISTS idx_users_last_seen ON public.users(last_seen);

CREATE INDEX IF NOT EXISTS idx_leads_advertised_phone_number ON public.leads(advertised_phone_number);
CREATE INDEX IF NOT EXISTS idx_leads_call_count ON public.leads(call_count);
CREATE INDEX IF NOT EXISTS idx_leads_last_call_time ON public.leads(last_call_time);

-- 6. Add comments for documentation
COMMENT ON TABLE public.organization_tata_tele_config IS 'Stores Tata Tele Smartflo configuration for each organization';
COMMENT ON TABLE public.call_logs IS 'Logs all call activities including inbound/outbound calls and their outcomes';

COMMENT ON COLUMN public.organization_tata_tele_config.organization_id IS 'Reference to the organization user';
COMMENT ON COLUMN public.organization_tata_tele_config.smartflo_api_key IS 'Smartflo API key for authentication';
COMMENT ON COLUMN public.organization_tata_tele_config.smartflo_api_secret IS 'Smartflo API secret for authentication';
COMMENT ON COLUMN public.organization_tata_tele_config.smartflo_account_id IS 'Smartflo account identifier';
COMMENT ON COLUMN public.organization_tata_tele_config.smartflo_phone_number IS 'Phone number used in advertisements';

COMMENT ON COLUMN public.call_logs.organization_id IS 'Organization that owns this call';
COMMENT ON COLUMN public.call_logs.lead_id IS 'Lead associated with this call (if any)';
COMMENT ON COLUMN public.call_logs.agent_id IS 'Agent who handled this call';
COMMENT ON COLUMN public.call_logs.smartflo_call_id IS 'Unique call ID from Smartflo';
COMMENT ON COLUMN public.call_logs.call_type IS 'Type of call: inbound or outbound';
COMMENT ON COLUMN public.call_logs.call_status IS 'Current status of the call';
COMMENT ON COLUMN public.call_logs.call_outcome IS 'Outcome of the call for lead qualification';

COMMENT ON COLUMN public.users.is_available_for_calls IS 'Whether the agent is available to receive calls';
COMMENT ON COLUMN public.users.last_seen IS 'Last time the agent was active in the system';
COMMENT ON COLUMN public.users.current_call_id IS 'ID of the current active call (if any)';

COMMENT ON COLUMN public.leads.advertised_phone_number IS 'Phone number used in advertisements for this lead';
COMMENT ON COLUMN public.leads.call_count IS 'Total number of calls made/received for this lead';
COMMENT ON COLUMN public.leads.last_call_time IS 'Timestamp of the last call for this lead';

-- 027_call_logs.sql
-- CRM: table call_logs

BEGIN;

CREATE TABLE IF NOT EXISTS public.call_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  lead_id text,
  agent_id uuid,
  smartflo_call_id text NOT NULL,
  call_type text NOT NULL,
  caller_number text,
  called_number text,
  call_status text NOT NULL,
  call_duration integer DEFAULT 0,
  call_start_time timestamptz,
  call_end_time timestamptz,
  recording_url text,
  call_outcome text,
  notes text,
  created_at timestamptz DEFAULT now(),
  tata_agent_id text,
  tata_agent_name text,
  tata_agent_number text,
  calling_platform text DEFAULT 'tata_tele',
  webhook_metadata jsonb,
  description text,
  rating integer,
  CONSTRAINT call_logs_pkey PRIMARY KEY (id),
  CONSTRAINT call_logs_call_outcome_check CHECK (call_outcome IN (
    'interested', 'not_interested', 'callback_requested', 'wrong_number', 'no_response', 'other'
  )),
  CONSTRAINT call_logs_call_status_check CHECK (call_status IN (
    'initiated', 'ringing', 'answered', 'completed', 'failed', 'busy', 'no_answer', 'missed'
  )),
  CONSTRAINT call_logs_call_type_check CHECK (call_type IN ('inbound', 'outbound')),
  CONSTRAINT call_logs_calling_platform_check CHECK (calling_platform IN ('tata_tele', 'callerdesk', 'ivrwale')),
  CONSTRAINT call_logs_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.users(id),
  CONSTRAINT call_logs_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id),
  CONSTRAINT call_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id)
);

CREATE INDEX IF NOT EXISTS idx_call_logs_organization_id ON public.call_logs (organization_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_agent_id ON public.call_logs (agent_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_lead_id ON public.call_logs (lead_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_call_status ON public.call_logs (call_status);
CREATE INDEX IF NOT EXISTS idx_call_logs_call_type ON public.call_logs (call_type);
CREATE INDEX IF NOT EXISTS idx_call_logs_created_at ON public.call_logs (created_at);
CREATE INDEX IF NOT EXISTS idx_call_logs_smartflo_call_id ON public.call_logs (smartflo_call_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_calling_platform ON public.call_logs (calling_platform);
CREATE INDEX IF NOT EXISTS idx_call_logs_webhook_metadata ON public.call_logs USING gin (webhook_metadata);
CREATE INDEX IF NOT EXISTS idx_call_logs_org_created ON public.call_logs (organization_id, created_at DESC);

COMMIT;

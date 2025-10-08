-- Add Smartflo configuration table
CREATE TABLE IF NOT EXISTS public.smartflo_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  api_token text NOT NULL,
  api_key text NOT NULL,
  caller_number text NOT NULL,
  destination_type text NOT NULL CHECK (destination_type IN ('agent', 'system')),
  destination_value text NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add call logs table
CREATE TABLE IF NOT EXISTS public.call_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text REFERENCES public.leads(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  call_id text NOT NULL, -- Smartflo call ID
  caller_number text NOT NULL,
  recipient_number text NOT NULL,
  call_status text NOT NULL CHECK (call_status IN ('initiated', 'ringing', 'answered', 'completed', 'failed', 'busy', 'no_answer')),
  call_duration integer DEFAULT 0, -- in seconds
  call_start_time timestamptz,
  call_end_time timestamptz,
  recording_url text,
  call_notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_smartflo_config_user_id ON public.smartflo_config(user_id);
CREATE INDEX IF NOT EXISTS idx_smartflo_config_is_active ON public.smartflo_config(is_active);
CREATE INDEX IF NOT EXISTS idx_call_logs_lead_id ON public.call_logs(lead_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_user_id ON public.call_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_call_status ON public.call_logs(call_status);
CREATE INDEX IF NOT EXISTS idx_call_logs_created_at ON public.call_logs(created_at);

-- Add updated_at triggers
CREATE TRIGGER trg_smartflo_config_touch_updated_at
  BEFORE UPDATE ON public.smartflo_config
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

CREATE TRIGGER trg_call_logs_touch_updated_at
  BEFORE UPDATE ON public.call_logs
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

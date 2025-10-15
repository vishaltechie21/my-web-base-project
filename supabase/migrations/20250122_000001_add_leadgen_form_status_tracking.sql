-- Add leadgen form status tracking table
-- This table stores the status and metadata of Facebook leadgen forms for optimized processing

CREATE TABLE IF NOT EXISTS public.leadgen_form_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id text NOT NULL UNIQUE,
  form_name text,
  account_id text,
  platform text DEFAULT 'meta_ads',
  status text NOT NULL CHECK (status IN ('ACTIVE', 'PAUSED', 'DELETED')),
  confidence text NOT NULL CHECK (confidence IN ('HIGH', 'MEDIUM', 'LOW')),
  campaign_id text,
  campaign_name text,
  last_checked_at timestamptz DEFAULT now(),
  last_lead_time timestamptz,
  lead_count integer DEFAULT 0,
  last_fetch_time timestamptz,
  last_fetch_lead_id text,
  total_fetched integer DEFAULT 0,
  last_error text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_leadgen_form_status_form_id ON public.leadgen_form_status(form_id);
CREATE INDEX IF NOT EXISTS idx_leadgen_form_status_status ON public.leadgen_form_status(status);
CREATE INDEX IF NOT EXISTS idx_leadgen_form_status_account_id ON public.leadgen_form_status(account_id);
CREATE INDEX IF NOT EXISTS idx_leadgen_form_status_is_active ON public.leadgen_form_status(is_active);
CREATE INDEX IF NOT EXISTS idx_leadgen_form_status_last_checked ON public.leadgen_form_status(last_checked_at);

-- Add updated_at trigger
CREATE TRIGGER trg_leadgen_form_status_touch_updated_at
  BEFORE UPDATE ON public.leadgen_form_status
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- Add comments for documentation
COMMENT ON TABLE public.leadgen_form_status IS 'Tracks the status and metadata of Facebook leadgen forms for optimized lead processing';
COMMENT ON COLUMN public.leadgen_form_status.form_id IS 'Facebook leadgen form ID';
COMMENT ON COLUMN public.leadgen_form_status.status IS 'Current status of the form (ACTIVE, PAUSED, DELETED)';
COMMENT ON COLUMN public.leadgen_form_status.confidence IS 'Confidence level of the status determination (HIGH, MEDIUM, LOW)';
COMMENT ON COLUMN public.leadgen_form_status.last_fetch_time IS 'Last time leads were fetched from this form';
COMMENT ON COLUMN public.leadgen_form_status.total_fetched IS 'Total number of leads fetched from this form';
COMMENT ON COLUMN public.leadgen_form_status.last_error IS 'Last error encountered while processing this form';

-- Create payroll integration tables for HRMS
-- Supports integration with external payroll systems via API

-- 1) Create payroll_sync_type enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payroll_sync_type') THEN
    CREATE TYPE public.payroll_sync_type AS ENUM ('salary', 'incentive', 'attendance', 'full');
  END IF;
END $$;

-- 2) Create payroll_sync_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payroll_sync_status') THEN
    CREATE TYPE public.payroll_sync_status AS ENUM ('success', 'failed', 'partial');
  END IF;
END $$;

-- 3) Create payroll_config table
CREATE TABLE IF NOT EXISTS public.payroll_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  payroll_provider text NOT NULL,
  api_endpoint text NOT NULL,
  api_key text NOT NULL,
  api_secret text NOT NULL,
  sync_enabled boolean NOT NULL DEFAULT false,
  last_sync_at timestamptz NULL,
  sync_frequency text NOT NULL DEFAULT 'monthly' CHECK (sync_frequency IN ('daily', 'weekly', 'monthly')),
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4) Create payroll_sync_logs table
CREATE TABLE IF NOT EXISTS public.payroll_sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sync_type public.payroll_sync_type NOT NULL,
  status public.payroll_sync_status NOT NULL,
  records_processed integer NOT NULL DEFAULT 0,
  records_synced integer NOT NULL DEFAULT 0,
  error_message text NULL,
  sync_started_at timestamptz NOT NULL DEFAULT now(),
  sync_completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5) Create indexes
CREATE INDEX IF NOT EXISTS idx_payroll_config_organization_id ON public.payroll_config(organization_id);
CREATE INDEX IF NOT EXISTS idx_payroll_config_sync_enabled ON public.payroll_config(sync_enabled) WHERE sync_enabled = true;
CREATE INDEX IF NOT EXISTS idx_payroll_config_payroll_provider ON public.payroll_config(payroll_provider);

CREATE INDEX IF NOT EXISTS idx_payroll_sync_logs_organization_id ON public.payroll_sync_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_payroll_sync_logs_sync_type ON public.payroll_sync_logs(sync_type);
CREATE INDEX IF NOT EXISTS idx_payroll_sync_logs_status ON public.payroll_sync_logs(status);
CREATE INDEX IF NOT EXISTS idx_payroll_sync_logs_sync_started_at ON public.payroll_sync_logs(sync_started_at DESC);
CREATE INDEX IF NOT EXISTS idx_payroll_sync_logs_organization_started ON public.payroll_sync_logs(organization_id, sync_started_at DESC);

-- 6) Create updated_at trigger for payroll_config
DROP TRIGGER IF EXISTS trg_payroll_config_touch_updated_at ON public.payroll_config;
CREATE TRIGGER trg_payroll_config_touch_updated_at
BEFORE UPDATE ON public.payroll_config
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 7) Add comments
COMMENT ON TABLE public.payroll_config IS 'Payroll system integration configuration per organization';
COMMENT ON TABLE public.payroll_sync_logs IS 'Payroll synchronization logs for audit trail';
COMMENT ON COLUMN public.payroll_config.payroll_provider IS 'Payroll provider name (e.g., razorpay_payroll, greytip, zoho_payroll)';
COMMENT ON COLUMN public.payroll_config.api_key IS 'API key for payroll provider (should be encrypted in application layer)';
COMMENT ON COLUMN public.payroll_config.api_secret IS 'API secret for payroll provider (should be encrypted in application layer)';
COMMENT ON COLUMN public.payroll_config.sync_frequency IS 'How often to sync: daily, weekly, monthly';
COMMENT ON COLUMN public.payroll_config.metadata IS 'Additional provider-specific configuration in JSON format';
COMMENT ON COLUMN public.payroll_sync_logs.sync_type IS 'Type of sync: salary, incentive, attendance, or full';
COMMENT ON COLUMN public.payroll_sync_logs.records_processed IS 'Total records processed during sync';
COMMENT ON COLUMN public.payroll_sync_logs.records_synced IS 'Successfully synced records';


-- Create biometric integration tables for HRMS
-- Supports integration with biometric attendance devices via API

-- 1) Create biometric_sync_type enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'biometric_sync_type') THEN
    CREATE TYPE public.biometric_sync_type AS ENUM ('attendance', 'users', 'full');
  END IF;
END $$;

-- 2) Create biometric_sync_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'biometric_sync_status') THEN
    CREATE TYPE public.biometric_sync_status AS ENUM ('success', 'failed', 'partial');
  END IF;
END $$;

-- 3) Create biometric_devices table
CREATE TABLE IF NOT EXISTS public.biometric_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  device_name text NOT NULL,
  device_id text NOT NULL UNIQUE,
  device_type text NOT NULL,
  api_endpoint text NULL,
  api_key text NULL,
  location text NULL,
  is_active boolean NOT NULL DEFAULT true,
  last_sync_at timestamptz NULL,
  sync_frequency text NOT NULL DEFAULT 'daily' CHECK (sync_frequency IN ('realtime', 'hourly', 'daily')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4) Create biometric_sync_logs table
CREATE TABLE IF NOT EXISTS public.biometric_sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.biometric_devices(id) ON DELETE CASCADE,
  sync_type public.biometric_sync_type NOT NULL,
  status public.biometric_sync_status NOT NULL,
  records_processed integer NOT NULL DEFAULT 0,
  error_message text NULL,
  sync_started_at timestamptz NOT NULL DEFAULT now(),
  sync_completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5) Create indexes
CREATE INDEX IF NOT EXISTS idx_biometric_devices_organization_id ON public.biometric_devices(organization_id);
CREATE INDEX IF NOT EXISTS idx_biometric_devices_device_id ON public.biometric_devices(device_id);
CREATE INDEX IF NOT EXISTS idx_biometric_devices_is_active ON public.biometric_devices(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_biometric_devices_device_type ON public.biometric_devices(device_type);

CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_device_id ON public.biometric_sync_logs(device_id);
CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_sync_type ON public.biometric_sync_logs(sync_type);
CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_status ON public.biometric_sync_logs(status);
CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_sync_started_at ON public.biometric_sync_logs(sync_started_at DESC);
CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_device_started ON public.biometric_sync_logs(device_id, sync_started_at DESC);

-- 6) Create updated_at trigger for biometric_devices
DROP TRIGGER IF EXISTS trg_biometric_devices_touch_updated_at ON public.biometric_devices;
CREATE TRIGGER trg_biometric_devices_touch_updated_at
BEFORE UPDATE ON public.biometric_devices
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 7) Add comments
COMMENT ON TABLE public.biometric_devices IS 'Biometric attendance device configurations per organization';
COMMENT ON TABLE public.biometric_sync_logs IS 'Biometric device synchronization logs for audit trail';
COMMENT ON COLUMN public.biometric_devices.device_id IS 'Unique device identifier from biometric system';
COMMENT ON COLUMN public.biometric_devices.device_type IS 'Device type (e.g., zkt, real-time, api_based)';
COMMENT ON COLUMN public.biometric_devices.api_endpoint IS 'API endpoint for device integration (if API-based)';
COMMENT ON COLUMN public.biometric_devices.api_key IS 'API key for device authentication (should be encrypted in application layer)';
COMMENT ON COLUMN public.biometric_devices.sync_frequency IS 'How often to sync: realtime, hourly, daily';
COMMENT ON COLUMN public.biometric_sync_logs.sync_type IS 'Type of sync: attendance, users, or full';
COMMENT ON COLUMN public.biometric_sync_logs.records_processed IS 'Total records processed during sync';

-- 8) Grant permissions
GRANT ALL ON public.biometric_devices TO authenticated;
GRANT ALL ON public.biometric_devices TO service_role;
GRANT ALL ON public.biometric_sync_logs TO authenticated;
GRANT ALL ON public.biometric_sync_logs TO service_role;

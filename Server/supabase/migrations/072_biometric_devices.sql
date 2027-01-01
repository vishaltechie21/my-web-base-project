-- 072_biometric_devices.sql
-- HRMS: table biometric_devices

BEGIN;

CREATE TABLE IF NOT EXISTS public.biometric_devices (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  device_name text NOT NULL,
  device_id text NOT NULL,
  device_type text NOT NULL,
  api_endpoint text,
  api_key text,
  location text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  last_sync_at timestamptz,
  sync_frequency text NOT NULL DEFAULT 'daily',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT biometric_devices_pkey PRIMARY KEY (id),
  CONSTRAINT biometric_devices_device_id_key UNIQUE (device_id),
  CONSTRAINT biometric_devices_sync_frequency_check CHECK (sync_frequency IN ('realtime', 'hourly', 'daily')),
  CONSTRAINT biometric_devices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_biometric_devices_organization_id ON public.biometric_devices (organization_id);
CREATE INDEX IF NOT EXISTS idx_biometric_devices_device_id ON public.biometric_devices (device_id);
CREATE INDEX IF NOT EXISTS idx_biometric_devices_is_active ON public.biometric_devices (is_active)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_biometric_devices_device_type ON public.biometric_devices (device_type);

CREATE OR REPLACE TRIGGER trg_biometric_devices_touch_updated_at BEFORE UPDATE ON public.biometric_devices
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

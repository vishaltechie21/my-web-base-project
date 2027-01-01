-- 073_biometric_sync_logs.sql
-- HRMS: table biometric_sync_logs

BEGIN;

CREATE TABLE IF NOT EXISTS public.biometric_sync_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL,
  sync_type public.biometric_sync_type NOT NULL,
  status public.biometric_sync_status NOT NULL,
  records_processed integer NOT NULL DEFAULT 0,
  error_message text,
  sync_started_at timestamptz NOT NULL DEFAULT now(),
  sync_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT biometric_sync_logs_pkey PRIMARY KEY (id),
  CONSTRAINT biometric_sync_logs_device_id_fkey FOREIGN KEY (device_id) REFERENCES public.biometric_devices(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_device_id ON public.biometric_sync_logs (device_id);
CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_sync_type ON public.biometric_sync_logs (sync_type);
CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_status ON public.biometric_sync_logs (status);
CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_sync_started_at ON public.biometric_sync_logs (sync_started_at DESC);
CREATE INDEX IF NOT EXISTS idx_biometric_sync_logs_device_started ON public.biometric_sync_logs (device_id, sync_started_at DESC);

COMMIT;

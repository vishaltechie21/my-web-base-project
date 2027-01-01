-- Migration: Update call_logs check constraint to allow ivrwale as calling platform
-- Action: modify_constraint public.call_logs
-- Sequential Number: 110

ALTER TABLE public.call_logs DROP CONSTRAINT IF EXISTS call_logs_calling_platform_check;

ALTER TABLE public.call_logs ADD CONSTRAINT call_logs_calling_platform_check CHECK (
  calling_platform = ANY (ARRAY['tata_tele'::text, 'callerdesk'::text, 'ivrwale'::text])
);

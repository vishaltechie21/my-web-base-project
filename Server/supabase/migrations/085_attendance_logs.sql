-- 085_attendance_logs.sql
-- HRMS: table attendance_logs

BEGIN;

CREATE TABLE IF NOT EXISTS public.attendance_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  employee_id text NOT NULL,
  timestamp timestamptz NOT NULL,
  punch_type text DEFAULT 'IN',
  device_serial text,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT attendance_logs_pkey PRIMARY KEY (id),
  CONSTRAINT attendance_logs_employee_id_timestamp_key UNIQUE (employee_id, "timestamp")
);

CREATE INDEX IF NOT EXISTS idx_attendance_logs_employee_id ON public.attendance_logs (employee_id);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_timestamp ON public.attendance_logs ("timestamp");
CREATE INDEX IF NOT EXISTS idx_attendance_logs_combined ON public.attendance_logs (employee_id, "timestamp");

COMMIT;

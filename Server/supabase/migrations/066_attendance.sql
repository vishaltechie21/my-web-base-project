-- 066_attendance.sql
-- HRMS: table attendance

BEGIN;

CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  date date NOT NULL,
  check_in_time timestamptz,
  check_out_time timestamptz,
  break_duration_minutes integer NOT NULL DEFAULT 0,
  total_work_hours numeric(5,2),
  status public.attendance_status NOT NULL DEFAULT 'present',
  attendance_source public.attendance_source NOT NULL DEFAULT 'manual',
  biometric_device_id text,
  location text,
  remarks text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attendance_pkey PRIMARY KEY (id),
  CONSTRAINT attendance_user_id_date_key UNIQUE (user_id, date),
  CONSTRAINT attendance_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_attendance_user_id ON public.attendance (user_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance (date);
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON public.attendance (user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON public.attendance (status);
CREATE INDEX IF NOT EXISTS idx_attendance_source ON public.attendance (attendance_source);
CREATE INDEX IF NOT EXISTS idx_attendance_biometric_device_id ON public.attendance (biometric_device_id)
  WHERE biometric_device_id IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_attendance_touch_updated_at BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

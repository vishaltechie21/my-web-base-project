-- Create attendance table for HRMS attendance tracking
-- Supports multiple attendance sources: biometric, manual, mobile app

-- 1) Create attendance_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'attendance_status') THEN
    CREATE TYPE public.attendance_status AS ENUM ('present', 'absent', 'half_day', 'on_leave');
  END IF;
END $$;

-- 2) Create attendance_source enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'attendance_source') THEN
    CREATE TYPE public.attendance_source AS ENUM ('biometric', 'manual', 'mobile_app');
  END IF;
END $$;

-- 3) Create attendance table
CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date date NOT NULL,
  check_in_time timestamptz NULL,
  check_out_time timestamptz NULL,
  break_duration_minutes integer NOT NULL DEFAULT 0,
  total_work_hours numeric(5, 2) NULL,
  status public.attendance_status NOT NULL DEFAULT 'present',
  attendance_source public.attendance_source NOT NULL DEFAULT 'manual',
  biometric_device_id text NULL,
  location text NULL,
  remarks text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure one attendance record per user per day
  UNIQUE(user_id, date)
);

-- 4) Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_attendance_user_id ON public.attendance(user_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance(date);
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON public.attendance(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON public.attendance(status);
CREATE INDEX IF NOT EXISTS idx_attendance_source ON public.attendance(attendance_source);
CREATE INDEX IF NOT EXISTS idx_attendance_biometric_device_id ON public.attendance(biometric_device_id) WHERE biometric_device_id IS NOT NULL;

-- 5) Create updated_at trigger
DROP TRIGGER IF EXISTS trg_attendance_touch_updated_at ON public.attendance;
CREATE TRIGGER trg_attendance_touch_updated_at
BEFORE UPDATE ON public.attendance
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 6) Add comments
COMMENT ON TABLE public.attendance IS 'Employee attendance records with check-in/check-out times';
COMMENT ON COLUMN public.attendance.user_id IS 'Reference to employee (user id)';
COMMENT ON COLUMN public.attendance.date IS 'Attendance date';
COMMENT ON COLUMN public.attendance.check_in_time IS 'Check-in timestamp. NULL when biometric captured only a check-out (no check-in punch).';
COMMENT ON COLUMN public.attendance.check_out_time IS 'Check-out timestamp (nullable)';
COMMENT ON COLUMN public.attendance.break_duration_minutes IS 'Break duration in minutes';
COMMENT ON COLUMN public.attendance.total_work_hours IS 'Total work hours calculated';
COMMENT ON COLUMN public.attendance.status IS 'Attendance status: present, absent, half_day, on_leave';
COMMENT ON COLUMN public.attendance.attendance_source IS 'Source of attendance: biometric, manual, mobile_app';
COMMENT ON COLUMN public.attendance.biometric_device_id IS 'Biometric device ID if synced from device';
COMMENT ON COLUMN public.attendance.location IS 'Location for mobile app check-ins';


-- Create attendance_logs table to store raw biometric punches
CREATE TABLE IF NOT EXISTS public.attendance_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id TEXT NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
    punch_type TEXT DEFAULT 'IN',
    device_serial TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    -- Prevent duplicate punches (same employee at the exact same second)
    UNIQUE(employee_id, timestamp)
);

-- No RLS as per repository policy
-- Indices for performance
CREATE INDEX IF NOT EXISTS idx_attendance_logs_employee_id ON public.attendance_logs(employee_id);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_timestamp ON public.attendance_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_combined ON public.attendance_logs(employee_id, timestamp);

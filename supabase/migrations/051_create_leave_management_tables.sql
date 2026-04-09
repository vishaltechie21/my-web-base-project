-- Create leave management tables for HRMS
-- Includes leave types, leave requests, and leave balances

-- 1) Create leave_request_status enum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'leave_request_status') THEN
    CREATE TYPE public.leave_request_status AS ENUM ('pending', 'approved', 'rejected', 'cancelled');
  END IF;
END $$;

-- 2) Create leave_types table
CREATE TABLE IF NOT EXISTS public.leave_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  max_days_per_year integer NOT NULL DEFAULT 0,
  carry_forward_allowed boolean NOT NULL DEFAULT false,
  requires_approval boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure unique leave type names per organization
  UNIQUE(organization_id, name)
);

-- Leave Policy Enhancement Migration
ALTER TABLE leave_types
  ADD COLUMN IF NOT EXISTS max_carry_forward_days INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_encashable BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS probation_eligible BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS probation_months_required INTEGER DEFAULT 0;

-- Add max_days_per_month column to leave_types table
-- This allows organizations to configure a monthly cap on each leave type
-- NULL means no monthly limit (only yearly limit applies)

ALTER TABLE leave_types
ADD COLUMN IF NOT EXISTS max_days_per_month integer NULL;

COMMENT ON COLUMN leave_types.max_days_per_month
IS 'Maximum number of leave days an employee can take per calendar month. NULL means no monthly limit.';

-- Short Leave (SL) support columns on leave_types
-- SL works on an hour/day/month basis instead of day/month/year
ALTER TABLE public.leave_types
  ADD COLUMN IF NOT EXISTS is_short_leave boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS max_hours_per_leave numeric(4,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS max_leaves_per_month integer DEFAULT NULL;

COMMENT ON COLUMN public.leave_types.is_short_leave
IS 'Whether this leave type is a Short Leave (hour-based instead of day-based).';

COMMENT ON COLUMN public.leave_types.max_hours_per_leave
IS 'Maximum number of hours allowed per Short Leave instance. Only applicable when is_short_leave = true.';

COMMENT ON COLUMN public.leave_types.max_leaves_per_month
IS 'Maximum number of Short Leave instances an employee can take per calendar month. Only applicable when is_short_leave = true.';

-- 3) Create leave_requests table
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  leave_type_id uuid NOT NULL REFERENCES public.leave_types(id) ON DELETE RESTRICT,
  start_date date NOT NULL,
  end_date date NOT NULL,
  total_days integer NOT NULL,
  reason text NOT NULL,
  status public.leave_request_status NOT NULL DEFAULT 'pending',
  approved_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at timestamptz NULL,
  rejection_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure end_date is after start_date
  CONSTRAINT check_leave_dates CHECK (end_date >= start_date)
);

-- Short Leave (SL) support columns on leave_requests
ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS is_short_leave boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sl_date date DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS sl_start_time time DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS sl_hours numeric(4,2) DEFAULT NULL;

COMMENT ON COLUMN public.leave_requests.is_short_leave
IS 'Whether this leave request is a Short Leave.';

COMMENT ON COLUMN public.leave_requests.sl_date
IS 'The date of the Short Leave. Only applicable when is_short_leave = true.';

COMMENT ON COLUMN public.leave_requests.sl_start_time
IS 'The time within the shift when the Short Leave starts. Only applicable when is_short_leave = true.';

COMMENT ON COLUMN public.leave_requests.sl_hours
IS 'Actual deductible hours for this Short Leave (capped to remaining shift time). Only applicable when is_short_leave = true.';

-- 4) Create leave_balances table
CREATE TABLE IF NOT EXISTS public.leave_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  leave_type_id uuid NOT NULL REFERENCES public.leave_types(id) ON DELETE CASCADE,
  year integer NOT NULL,
  allocated_days integer NOT NULL DEFAULT 0,
  used_days integer NOT NULL DEFAULT 0,
  carried_forward_days integer NOT NULL DEFAULT 0,
  available_days integer GENERATED ALWAYS AS (allocated_days + carried_forward_days - used_days) STORED,
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure one balance record per user per leave type per year
  UNIQUE(user_id, leave_type_id, year)
);

-- 5) Create indexes
CREATE INDEX IF NOT EXISTS idx_leave_types_organization_id ON public.leave_types(organization_id);
CREATE INDEX IF NOT EXISTS idx_leave_types_is_active ON public.leave_types(is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_leave_requests_user_id ON public.leave_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_leave_type_id ON public.leave_requests(leave_type_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON public.leave_requests(status);
CREATE INDEX IF NOT EXISTS idx_leave_requests_start_date ON public.leave_requests(start_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_end_date ON public.leave_requests(end_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_approved_by ON public.leave_requests(approved_by) WHERE approved_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leave_balances_user_id ON public.leave_balances(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_balances_leave_type_id ON public.leave_balances(leave_type_id);
CREATE INDEX IF NOT EXISTS idx_leave_balances_year ON public.leave_balances(year);
CREATE INDEX IF NOT EXISTS idx_leave_balances_user_year ON public.leave_balances(user_id, year);

-- Short Leave indexes
CREATE INDEX IF NOT EXISTS idx_leave_requests_short_leave
  ON public.leave_requests(is_short_leave, sl_date)
  WHERE is_short_leave = true;

CREATE INDEX IF NOT EXISTS idx_leave_types_short_leave
  ON public.leave_types(is_short_leave)
  WHERE is_short_leave = true;

-- 6) Create updated_at triggers
DROP TRIGGER IF EXISTS trg_leave_types_touch_updated_at ON public.leave_types;
CREATE TRIGGER trg_leave_types_touch_updated_at
BEFORE UPDATE ON public.leave_types
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

DROP TRIGGER IF EXISTS trg_leave_requests_touch_updated_at ON public.leave_requests;
CREATE TRIGGER trg_leave_requests_touch_updated_at
BEFORE UPDATE ON public.leave_requests
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

DROP TRIGGER IF EXISTS trg_leave_balances_touch_updated_at ON public.leave_balances;
CREATE TRIGGER trg_leave_balances_touch_updated_at
BEFORE UPDATE ON public.leave_balances
FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 7) Add comments
COMMENT ON TABLE public.leave_types IS 'Leave type definitions per organization (e.g., Sick Leave, Casual Leave)';
COMMENT ON TABLE public.leave_requests IS 'Employee leave requests with approval workflow';
COMMENT ON TABLE public.leave_balances IS 'Employee leave balances per leave type per year';
COMMENT ON COLUMN public.leave_balances.available_days IS 'Computed column: allocated + carried_forward - used';


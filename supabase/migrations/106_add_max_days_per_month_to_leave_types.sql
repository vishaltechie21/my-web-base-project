-- Add max_days_per_month column to leave_types table
-- This allows organizations to configure a monthly cap on each leave type
-- NULL means no monthly limit (only yearly limit applies)

ALTER TABLE public.leave_types
ADD COLUMN IF NOT EXISTS max_days_per_month integer NULL;

COMMENT ON COLUMN public.leave_types.max_days_per_month
IS 'Maximum number of leave days an employee can take per calendar month. NULL means no monthly limit.';

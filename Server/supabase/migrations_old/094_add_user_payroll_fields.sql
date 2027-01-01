-- ============================================================================
-- Migration: 094_add_user_payroll_fields.sql
-- Description: Additive columns for employee payroll info (UAN, ESI, Bank Name, Exit Date)
--              and leave paid/unpaid classification.
-- ============================================================================

-- Add payroll identifier columns to users
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS uan_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS esi_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS bank_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS date_of_exit DATE NULL;

CREATE INDEX IF NOT EXISTS idx_users_uan_number ON public.users(uan_number) WHERE uan_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_esi_number ON public.users(esi_number) WHERE esi_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_date_of_exit ON public.users(date_of_exit) WHERE date_of_exit IS NOT NULL;

-- Add is_paid column to leave_types to distinguish paid vs LOP leaves
ALTER TABLE public.leave_types
  ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT true;

-- Update any obvious unpaid leave types if they exist
UPDATE public.leave_types
SET is_paid = false
WHERE is_paid = true AND (
  name ILIKE '%unpaid%' OR
  name ILIKE '%loss of pay%' OR
  name ILIKE '%lop%'
);

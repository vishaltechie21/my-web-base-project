-- Migration: Add advanced fields to leave_types table
-- Adds columns to support short leave, probation rules, carry forward limits, and encashment.

ALTER TABLE public.leave_types 
  ADD COLUMN IF NOT EXISTS max_days_per_month integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS max_carry_forward_days integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_encashable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS probation_eligible boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS probation_months_required integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_short_leave boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS max_hours_per_leave integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS max_leaves_per_month integer DEFAULT NULL;

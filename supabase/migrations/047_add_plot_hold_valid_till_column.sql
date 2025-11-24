-- Migration: Add hold_valid_till column to plots
-- Purpose: Allow manual hold expiry dates for individual units

ALTER TABLE public.plots
  ADD COLUMN IF NOT EXISTS hold_valid_till timestamptz;

COMMENT ON COLUMN public.plots.hold_valid_till IS
  'Timestamp indicating when a unit hold should automatically expire.';



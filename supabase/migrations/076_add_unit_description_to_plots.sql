-- Migration: Add unit_description column to plots table
-- This migration adds a unit_description field to store optional unit descriptions
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer

-- Add unit_description column to plots table (nullable for optional field)
ALTER TABLE public.plots
  ADD COLUMN IF NOT EXISTS unit_description text;

-- Add helpful comment for documentation
COMMENT ON COLUMN public.plots.unit_description IS 'Optional description of the unit (max 100 characters, must contain at least one alphabet character)';


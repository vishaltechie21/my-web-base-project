-- Migration: Add width, length, and dimension_unit to plots table
-- This migration adds dimension fields to plots for storing width and length measurements
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer

-- 1) Add dimension columns to plots table (nullable for backward compatibility)
ALTER TABLE public.plots
  ADD COLUMN IF NOT EXISTS width numeric,
  ADD COLUMN IF NOT EXISTS length numeric,
  ADD COLUMN IF NOT EXISTS dimension_unit text;

-- 2) Add helpful comments for documentation
COMMENT ON COLUMN public.plots.width IS 'Width of the plot in the specified dimension_unit. When plot_size is in "gaj", this should be in feet (ft).';
COMMENT ON COLUMN public.plots.length IS 'Length of the plot in the specified dimension_unit. When plot_size is in "gaj", this should be in feet (ft).';
COMMENT ON COLUMN public.plots.dimension_unit IS 'Unit for width and length measurements (e.g., "ft", "m", "yd"). When plot_size is in "gaj", this must be "ft".';


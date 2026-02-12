-- Add expected_registry_date column to plots table
ALTER TABLE public.plots ADD COLUMN IF NOT EXISTS expected_registry_date DATE;

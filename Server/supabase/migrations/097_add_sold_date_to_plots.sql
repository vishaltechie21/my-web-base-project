-- Add sold_date column to plots table
ALTER TABLE public.plots ADD COLUMN IF NOT EXISTS sold_date DATE;

-- Update existing sold and registry plots with their created_at as a fallback if needed
-- or leave as null if we want to enforce manual entry.
-- For now, letting it be null.

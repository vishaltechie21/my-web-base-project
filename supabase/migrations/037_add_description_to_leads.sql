-- Add description column to leads table
-- This migration adds a description field to store additional notes or details about leads

-- Add description column to leads table
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS description text;

-- Add comment to explain the field
COMMENT ON COLUMN public.leads.description IS 'Additional notes or detailed information about the lead';


-- Add registry_date column to plots table
ALTER TABLE plots ADD COLUMN IF NOT EXISTS registry_date TIMESTAMP WITH TIME ZONE;

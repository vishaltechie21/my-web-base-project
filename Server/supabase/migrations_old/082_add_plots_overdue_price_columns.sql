-- Migration: Add overdue price columns to plots table
-- Description: Adds overdue_price_date and overdue_price columns to track units with overdue payments.

-- Add columns safely
ALTER TABLE public.plots ADD COLUMN IF NOT EXISTS overdue_price_date timestamp with time zone NULL;
ALTER TABLE public.plots ADD COLUMN IF NOT EXISTS overdue_price numeric NULL;

-- Create performance index
CREATE INDEX IF NOT EXISTS idx_plots_overdue_price_date ON public.plots (overdue_price_date) WHERE overdue_price_date IS NOT NULL;

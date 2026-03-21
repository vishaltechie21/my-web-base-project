-- Migration: Update Assignment Method Check Constraint
-- This migration updates the check constraint on assignment_rules table to include 'location_based'

-- Drop the existing constraint
ALTER TABLE public.assignment_rules 
DROP CONSTRAINT IF EXISTS check_assignment_method;

-- Add the updated constraint
ALTER TABLE public.assignment_rules 
ADD CONSTRAINT check_assignment_method 
CHECK (assignment_method IN ('round_robin', 'load_based', 'performance_based', 'location_based'));

-- Update comment
COMMENT ON COLUMN public.assignment_rules.assignment_method IS 'Assignment algorithm: round_robin, load_based, performance_based, or location_based';
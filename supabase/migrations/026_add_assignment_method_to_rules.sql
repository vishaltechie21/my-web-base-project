-- Migration: Add Assignment Method to Assignment Rules
-- This migration adds assignment_method column to assignment_rules table
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- 1. Add assignment_method column to assignment_rules table
ALTER TABLE public.assignment_rules 
ADD COLUMN assignment_method text NOT NULL DEFAULT 'round_robin';

-- 2. Add constraint to ensure valid algorithm values
ALTER TABLE public.assignment_rules 
ADD CONSTRAINT check_assignment_method 
CHECK (assignment_method IN ('round_robin', 'load_based', 'performance_based'));

-- 3. Create index for assignment_method for better query performance
CREATE INDEX IF NOT EXISTS idx_assignment_rules_assignment_method 
ON public.assignment_rules(assignment_method);

-- 4. Add comment for documentation
COMMENT ON COLUMN public.assignment_rules.assignment_method IS 'Assignment algorithm: round_robin, load_based, or performance_based';

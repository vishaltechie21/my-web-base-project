-- Migration: Add project_id to assignment_rules table
-- This migration adds a project reference to assignment rules to link rules with projects
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer

-- 1. Add project_id column to assignment_rules table (nullable for backward compatibility)
ALTER TABLE public.assignment_rules 
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;

-- 2. Create index for better performance
CREATE INDEX IF NOT EXISTS idx_assignment_rules_project_id ON public.assignment_rules(project_id);

-- 3. Add helpful comment for documentation
COMMENT ON COLUMN public.assignment_rules.project_id IS 'Reference to the project this rule is linked to. When set, agents in this rule will automatically get access to the project. Nullable to support rules without project links.';


-- Add lead_statuses column to users table
-- This column stores organization-specific allowed lead statuses as a text array
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Add lead_statuses column if it doesn't exist
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS lead_statuses text[] DEFAULT ARRAY[]::text[];

-- Create GIN index for array queries (similar to permissions column)
CREATE INDEX IF NOT EXISTS idx_users_lead_statuses ON public.users USING GIN (lead_statuses);

-- Add comment to explain the column purpose
COMMENT ON COLUMN public.users.lead_statuses IS 'Array of lead statuses allowed for this organization. Only populated for organization users (role=organization). Empty array means organization uses default hardcoded statuses.';


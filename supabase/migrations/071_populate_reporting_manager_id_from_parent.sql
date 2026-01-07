-- Populate reporting_manager_id for agents from their parent_id
-- This migration ensures that agents have their reporting_manager_id set based on their parent_id
-- (where parent_id points to their manager)

-- Update all agents to set reporting_manager_id = parent_id
-- Only update where:
--   1. role = 'agent'
--   2. parent_id IS NOT NULL (agent has a parent)
--   3. reporting_manager_id IS NULL or different from parent_id
--   4. parent_id points to a user with role = 'manager' (safety check)

UPDATE public.users
SET reporting_manager_id = parent_id
WHERE role = 'agent'
  AND parent_id IS NOT NULL
  AND (reporting_manager_id IS NULL OR reporting_manager_id != parent_id)
  AND EXISTS (
    SELECT 1 
    FROM public.users AS parent_user
    WHERE parent_user.id = users.parent_id
      AND parent_user.role = 'manager'
  );

-- Add comment
COMMENT ON COLUMN public.users.reporting_manager_id IS 'Reference to reporting manager (user id). For agents, this should match parent_id when parent is a manager.';


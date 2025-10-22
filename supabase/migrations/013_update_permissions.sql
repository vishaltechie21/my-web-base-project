-- Update permissions for new role naming convention
-- This migration updates existing permissions to use the new role names:
-- super_admin -> organization
-- sub_admin -> manager  
-- user -> agent

-- Update existing Organizations (formerly super_admin) to have correct permissions
-- This gives existing Organizations permissions to manage managers and agents
UPDATE public.users 
SET permissions = ARRAY[
  'block_unblock_agents',
  'block_unblock_managers',
  'assign_leads',
  'view_analytics',
  'export_data',
  'manage_managers',
  'manage_agents',
  'view_leads'
]
WHERE role = 'organization' AND (
  permissions IS NULL OR 
  permissions = ARRAY[]::text[] OR
  array_to_string(permissions, ',') LIKE '%super_admin%' OR
  array_to_string(permissions, ',') LIKE '%sub_admin%' OR
  array_to_string(permissions, ',') LIKE '%user%'
);

-- Update comment to reflect the new role naming convention
COMMENT ON COLUMN public.users.permissions IS 'Array of permissions granted to Organization users. Only applies to organization role. Permissions include: block_unblock_agents, block_unblock_managers, assign_leads, view_analytics, export_data, manage_managers, manage_agents, view_leads';

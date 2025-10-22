-- Add permissions column to users table if it doesn't exist
-- This migration adds support for Super Admin permissions

-- Add permissions column if it doesn't exist
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS permissions text[] DEFAULT ARRAY[]::text[];

-- Create index for permissions column
CREATE INDEX IF NOT EXISTS idx_users_permissions ON public.users USING GIN (permissions);

-- Update existing Super Admins to have default permissions
-- This gives existing Super Admins all permissions by default
UPDATE public.users 
SET permissions = ARRAY[
  'block_unblock_users',
  'block_unblock_sub_admins',
  'assign_leads',
  'view_analytics',
  'export_data',
  'manage_sub_admins',
  'manage_users',
  'view_leads'
]
WHERE role = 'super_admin' AND permissions IS NULL;

-- Add comment to explain the permissions column
COMMENT ON COLUMN public.users.permissions IS 'Array of permissions granted to Super Admin users. Only applies to super_admin role.';

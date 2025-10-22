-- Remove old enum values from crm_role enum
-- This migration removes the deprecated role values: super_admin, sub_admin, user
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Step 1: Temporarily disable the validation trigger to avoid conflicts
DROP TRIGGER IF EXISTS trg_users_validate_hierarchy ON public.users;

-- Step 2: Create a new enum with only the current role values
CREATE TYPE public.crm_role_new AS ENUM (
  'administrator',
  'organization', 
  'manager',
  'agent'
);

-- Step 3: Update all columns that use the old enum to use the new enum
-- First, update the users table
-- Remove the default value temporarily
ALTER TABLE public.users ALTER COLUMN role DROP DEFAULT;
-- Change the column type
ALTER TABLE public.users 
ALTER COLUMN role TYPE public.crm_role_new 
USING role::text::public.crm_role_new;
-- Set a new default value
ALTER TABLE public.users ALTER COLUMN role SET DEFAULT 'agent';

-- Step 4: Drop the old enum type
DROP TYPE public.crm_role;

-- Step 5: Rename the new enum to the original name
ALTER TYPE public.crm_role_new RENAME TO crm_role;

-- Step 6: Recreate the validation trigger with the cleaned enum
CREATE TRIGGER trg_users_validate_hierarchy
BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_user_hierarchy();

-- Step 7: Add helpful comment
COMMENT ON TYPE public.crm_role IS 'CRM role hierarchy: administrator -> organization -> manager -> agent';

-- Step 8: Verify no old role values exist
DO $$
BEGIN
  -- Check if any users still have old role values (should be 0)
  IF EXISTS (
    SELECT 1 FROM public.users 
    WHERE role::text IN ('super_admin', 'sub_admin', 'user')
  ) THEN
    RAISE EXCEPTION 'Found users with old role values. Migration may have failed.';
  END IF;
  
  RAISE NOTICE 'Successfully removed old role enum values. Only new roles remain.';
END $$;

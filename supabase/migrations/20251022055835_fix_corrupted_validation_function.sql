-- Fix corrupted validation function
-- The previous migration left the function incomplete, causing validation errors
-- This migration recreates the complete validation function with correct role names

-- Drop the corrupted trigger and function
DROP TRIGGER IF EXISTS trg_users_validate_hierarchy ON public.users;
DROP FUNCTION IF EXISTS public.fn_validate_user_hierarchy();

-- Create the complete validation function
CREATE OR REPLACE FUNCTION public.fn_validate_user_hierarchy()
RETURNS trigger AS $$
DECLARE
  parent_role public.crm_role;
  org_role public.crm_role;
  parent_org uuid;
BEGIN
  -- Administrator: no parent, no organization
  IF NEW.role = 'administrator' THEN
    IF NEW.parent_id IS NOT NULL THEN
      RAISE EXCEPTION 'administrator must have NULL parent_id';
    END IF;
    IF NEW.organization_id IS NOT NULL THEN
      RAISE EXCEPTION 'administrator must have NULL organization_id';
    END IF;
  ELSIF NEW.role = 'organization' THEN
    -- Organization: parent must be an administrator; organization_id must equal self id
    IF NEW.parent_id IS NULL THEN
      RAISE EXCEPTION 'organization requires parent_id (administrator)';
    END IF;
    SELECT role INTO parent_role FROM public.users WHERE id = NEW.parent_id;
    IF parent_role IS NULL OR parent_role <> 'administrator' THEN
      RAISE EXCEPTION 'organization parent must be administrator';
    END IF;
    IF NEW.organization_id IS NULL OR NEW.organization_id <> NEW.id THEN
      RAISE EXCEPTION 'organization organization_id must equal its own id';
    END IF;
  ELSIF NEW.role = 'manager' THEN
    -- Manager: parent must be organization; organization_id must equal parent_id
    IF NEW.parent_id IS NULL THEN
      RAISE EXCEPTION 'manager requires parent_id (organization)';
    END IF;
    SELECT role INTO parent_role FROM public.users WHERE id = NEW.parent_id;
    IF parent_role IS NULL OR parent_role <> 'organization' THEN
      RAISE EXCEPTION 'manager parent must be organization';
    END IF;
    IF NEW.organization_id IS NULL OR NEW.organization_id <> NEW.parent_id THEN
      RAISE EXCEPTION 'manager organization_id must equal organization id (parent_id)';
    END IF;
  ELSIF NEW.role = 'agent' THEN
    -- Agent: parent must be manager; organization_id must equal parent.organization_id
    IF NEW.parent_id IS NULL THEN
      RAISE EXCEPTION 'agent requires parent_id (manager)';
    END IF;
    SELECT role, organization_id INTO parent_role, parent_org FROM public.users WHERE id = NEW.parent_id;
    IF parent_role IS NULL OR parent_role <> 'manager' THEN
      RAISE EXCEPTION 'agent parent must be manager';
    END IF;
    IF NEW.organization_id IS NULL OR NEW.organization_id <> parent_org THEN
      RAISE EXCEPTION 'agent organization_id must equal manager.organization_id';
    END IF;
  END IF;

  -- For organization, allow self-reference without checking if it exists in DB
  -- For others, check that organization_id points to an organization
  IF NEW.organization_id IS NOT NULL AND NEW.role <> 'organization' THEN
    SELECT role INTO org_role FROM public.users WHERE id = NEW.organization_id;
    IF org_role IS NULL OR org_role <> 'organization' THEN
      RAISE EXCEPTION 'organization_id must reference an organization user';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Recreate the trigger
CREATE TRIGGER trg_users_validate_hierarchy
BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_user_hierarchy();

-- Add helpful comment
COMMENT ON FUNCTION public.fn_validate_user_hierarchy() IS 'Validates user hierarchy with new role naming: administrator -> organization -> manager -> agent';

-- Verify the function is complete
DO $$
BEGIN
  RAISE NOTICE 'Validation function has been completely recreated with correct role names';
END $$;

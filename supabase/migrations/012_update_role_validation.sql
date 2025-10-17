-- Step 2: Update existing data and validation function
-- This migration updates user records and validation logic to use new role names

-- First, temporarily disable the validation trigger to avoid conflicts
DROP TRIGGER IF EXISTS trg_users_validate_hierarchy ON public.users;

-- Update the hierarchy validation function to use new role names
CREATE OR REPLACE FUNCTION public.fn_validate_user_hierarchy()
RETURNS trigger AS $$
DECLARE
    parent_role public.crm_role;
BEGIN
    -- Skip validation for updates that don't change role or hierarchy fields
    IF TG_OP = 'UPDATE' AND 
       OLD.role = NEW.role AND 
       OLD.parent_id = NEW.parent_id AND 
       OLD.organization_id = NEW.organization_id THEN
        RETURN NEW;
    END IF;

    -- Validate based on role
    IF NEW.role = 'administrator' THEN
        -- Administrator: no parent, no organization_id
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
            RAISE EXCEPTION 'manager organization_id must equal parent_id';
        END IF;
    ELSIF NEW.role = 'agent' THEN
        -- Agent: parent must be manager; organization_id must equal grandparent_id
        IF NEW.parent_id IS NULL THEN
            RAISE EXCEPTION 'agent requires parent_id (manager)';
        END IF;
        SELECT role INTO parent_role FROM public.users WHERE id = NEW.parent_id;
        IF parent_role IS NULL OR parent_role <> 'manager' THEN
            RAISE EXCEPTION 'agent parent must be manager';
        END IF;
        -- Get the organization_id from the manager's parent (organization)
        SELECT organization_id INTO NEW.organization_id 
        FROM public.users 
        WHERE id = NEW.parent_id;
        IF NEW.organization_id IS NULL THEN
            RAISE EXCEPTION 'agent organization_id could not be determined from hierarchy';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Update all existing super_admin records to organization
UPDATE public.users 
SET role = 'organization' 
WHERE role = 'super_admin';

-- Update all existing sub_admin records to manager
UPDATE public.users 
SET role = 'manager' 
WHERE role = 'sub_admin';

-- Update all existing user records to agent
UPDATE public.users 
SET role = 'agent' 
WHERE role = 'user';

-- Recreate the trigger with the updated function
CREATE TRIGGER trg_users_validate_hierarchy
    BEFORE INSERT OR UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.fn_validate_user_hierarchy();

-- Update default role in users table
ALTER TABLE public.users ALTER COLUMN role SET DEFAULT 'agent';

-- Update comments to reflect the new role names
COMMENT ON COLUMN public.users.role IS 'User role: administrator, organization, manager, or agent';
COMMENT ON COLUMN public.users.organization_token IS 'Unique token for website lead submissions (organization only)';

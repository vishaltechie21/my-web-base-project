-- Maxpine CRM: Organization linkage and hierarchy validation
-- - Adds organization_id to users
-- - Validates role-based parent/organization relationships

-- 1) Add organization_id referencing users(id)
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS organization_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL;

-- Helpful index
CREATE INDEX IF NOT EXISTS idx_users_organization_id ON public.users(organization_id);

-- 2) Validation function to ensure hierarchical integrity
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
    -- Agent: parent must be manager or channel partner; organization_id must equal parent.organization_id
    IF NEW.parent_id IS NULL THEN
      RAISE EXCEPTION 'agent requires parent_id (manager or channel_partner)';
    END IF;
    SELECT role, organization_id INTO parent_role, parent_org FROM public.users WHERE id = NEW.parent_id;
    IF parent_role IS NULL OR parent_role NOT IN ('manager', 'channel_partner') THEN
      RAISE EXCEPTION 'agent parent must be manager or channel_partner';
    END IF;
    IF NEW.organization_id IS NULL OR NEW.organization_id <> parent_org THEN
      RAISE EXCEPTION 'agent organization_id must equal parent.organization_id';
    END IF;
  END IF;

  -- If organization_id is set, ensure it points to an organization
  IF NEW.organization_id IS NOT NULL THEN
    SELECT role INTO org_role FROM public.users WHERE id = NEW.organization_id;
    IF org_role IS NULL OR org_role <> 'organization' THEN
      RAISE EXCEPTION 'organization_id must reference an organization user';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3) Trigger to run validation before insert/update
DROP TRIGGER IF EXISTS trg_users_validate_hierarchy ON public.users;
CREATE TRIGGER trg_users_validate_hierarchy
BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_user_hierarchy();

-- RushClick CRM: Organization linkage and hierarchy validation
-- - Adds organization_id to users
-- - Validates role-based parent/organization relationships
-- - Adds audit_logs table stub (Edge Functions will write to it)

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
  ELSIF NEW.role = 'super_admin' THEN
    -- Super Admin: parent must be an administrator; organization_id must equal self id
    IF NEW.parent_id IS NULL THEN
      RAISE EXCEPTION 'super_admin requires parent_id (administrator)';
    END IF;
    SELECT role INTO parent_role FROM public.users WHERE id = NEW.parent_id;
    IF parent_role IS NULL OR parent_role <> 'administrator' THEN
      RAISE EXCEPTION 'super_admin parent must be administrator';
    END IF;
    IF NEW.organization_id IS NULL OR NEW.organization_id <> NEW.id THEN
      RAISE EXCEPTION 'super_admin organization_id must equal its own id';
    END IF;
  ELSIF NEW.role = 'sub_admin' THEN
    -- Sub Admin: parent must be super_admin; organization_id must equal parent_id
    IF NEW.parent_id IS NULL THEN
      RAISE EXCEPTION 'sub_admin requires parent_id (super_admin)';
    END IF;
    SELECT role INTO parent_role FROM public.users WHERE id = NEW.parent_id;
    IF parent_role IS NULL OR parent_role <> 'super_admin' THEN
      RAISE EXCEPTION 'sub_admin parent must be super_admin';
    END IF;
    IF NEW.organization_id IS NULL OR NEW.organization_id <> NEW.parent_id THEN
      RAISE EXCEPTION 'sub_admin organization_id must equal super_admin id (parent_id)';
    END IF;
  ELSIF NEW.role = 'user' THEN
    -- User: parent must be sub_admin; organization_id must equal parent.organization_id
    IF NEW.parent_id IS NULL THEN
      RAISE EXCEPTION 'user requires parent_id (sub_admin)';
    END IF;
    SELECT role, organization_id INTO parent_role, parent_org FROM public.users WHERE id = NEW.parent_id;
    IF parent_role IS NULL OR parent_role <> 'sub_admin' THEN
      RAISE EXCEPTION 'user parent must be sub_admin';
    END IF;
    IF NEW.organization_id IS NULL OR NEW.organization_id <> parent_org THEN
      RAISE EXCEPTION 'user organization_id must equal sub_admin.organization_id';
    END IF;
  END IF;

  -- If organization_id is set, ensure it points to a super_admin
  IF NEW.organization_id IS NOT NULL THEN
    SELECT role INTO org_role FROM public.users WHERE id = NEW.organization_id;
    IF org_role IS NULL OR org_role <> 'super_admin' THEN
      RAISE EXCEPTION 'organization_id must reference a super_admin user';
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

-- 4) Minimal audit log table (Edge Functions will insert entries)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id uuid NULL,
  payload jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity, entity_id);

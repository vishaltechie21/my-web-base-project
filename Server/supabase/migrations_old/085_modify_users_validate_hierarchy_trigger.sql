-- Migration: Modify public.fn_validate_user_hierarchy trigger function to allow flexible hierarchy mapping while preventing self-reference and circular dependency.

CREATE OR REPLACE FUNCTION public.fn_validate_user_hierarchy()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Prevent self-reference
  IF NEW.id = NEW.parent_id THEN
    RAISE EXCEPTION 'A user cannot be their own parent/manager';
  END IF;
  IF NEW.id = NEW.reporting_manager_id THEN
    RAISE EXCEPTION 'A user cannot report to themselves';
  END IF;

  -- Circular dependency check
  IF NEW.parent_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.users WHERE id = NEW.parent_id AND parent_id = NEW.id) THEN
      RAISE EXCEPTION 'Circular parent reference detected';
    END IF;
  END IF;

  IF NEW.reporting_manager_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.users WHERE id = NEW.reporting_manager_id AND reporting_manager_id = NEW.id) THEN
      RAISE EXCEPTION 'Circular reporting manager reference detected';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

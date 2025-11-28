-- Adds the HR role to the crm_role enum so HR users can be created
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum
    WHERE enumlabel = 'hr'
      AND enumtypid = (
        SELECT oid
        FROM pg_type
        WHERE typname = 'crm_role'
        LIMIT 1
      )
  ) THEN
    ALTER TYPE public.crm_role ADD VALUE 'hr';
  END IF;
END $$;

COMMENT ON TYPE public.crm_role IS 'CRM role hierarchy including administrator, organization, hr, manager, and agent';


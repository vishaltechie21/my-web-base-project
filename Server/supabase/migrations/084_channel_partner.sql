-- Adds the 'channel_partner' role to the crm_role enum for ERP access
-- Channel partners can access the ERP system to manage inventories and view their assigned projects

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum
    WHERE enumlabel = 'channel_partner'
      AND enumtypid = (
        SELECT oid
        FROM pg_type
        WHERE typname = 'crm_role'
        LIMIT 1
      )
  ) THEN
    ALTER TYPE public.crm_role ADD VALUE 'channel_partner';
  END IF;
END $$;

-- Update enum comment to include channel_partner
COMMENT ON TYPE public.crm_role IS 'CRM role hierarchy including administrator, organization, hr, manager, agent, channel_partner (ERP access), and other (specialized roles with profile types)';
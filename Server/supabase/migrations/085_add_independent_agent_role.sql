-- Adds the 'independent_agent' role to the crm_role enum for ERP access
-- Independent agents can access the ERP system similar to channel partners
-- but operate independently without being tied to a specific organization

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum
    WHERE enumlabel = 'independent_agent'
      AND enumtypid = (
        SELECT oid
        FROM pg_type
        WHERE typname = 'crm_role'
        LIMIT 1
      )
  ) THEN
    ALTER TYPE public.crm_role ADD VALUE 'independent_agent';
  END IF;
END $$;

-- Update enum comment to include independent_agent
COMMENT ON TYPE public.crm_role IS 'CRM role hierarchy including administrator, organization, hr, manager, agent, channel_partner (ERP access), independent_agent (ERP access), and other (specialized roles with profile types)';


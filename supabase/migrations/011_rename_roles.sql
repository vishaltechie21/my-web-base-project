-- Step 1: Add new enum values only (if they don't exist)
-- This migration adds the new role values to the enum type

DO $$ 
BEGIN
  -- Add 'organization' if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'organization' AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'crm_role')) THEN
    ALTER TYPE public.crm_role ADD VALUE 'organization';
  END IF;
  
  -- Add 'manager' if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'manager' AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'crm_role')) THEN
    ALTER TYPE public.crm_role ADD VALUE 'manager';
  END IF;
  
  -- Add 'agent' if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'agent' AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'crm_role')) THEN
    ALTER TYPE public.crm_role ADD VALUE 'agent';
  END IF;
END $$;


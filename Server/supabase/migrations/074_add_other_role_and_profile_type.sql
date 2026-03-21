-- Adds the 'other' role to the crm_role enum and profile_type column to users table
-- This allows organizations to create specialized users (Engineers, Doctors, Salesmen, etc.)
-- with customizable profile types that primarily use HRMS

-- 1) Add 'other' to crm_role enum
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum
    WHERE enumlabel = 'other'
      AND enumtypid = (
        SELECT oid
        FROM pg_type
        WHERE typname = 'crm_role'
        LIMIT 1
      )
  ) THEN
    ALTER TYPE public.crm_role ADD VALUE 'other';
  END IF;
END $$;

-- 2) Create profile_type enum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'profile_type') THEN
    CREATE TYPE public.profile_type AS ENUM (
      'site_manager',
      'engineer',
      'accountant',
      'receptionist',
      'it'
    );
  END IF;
END $$;

-- 3) Add profile_type column to users table
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS profile_type public.profile_type NULL;

-- 4) Create index for filtering/searching by profile_type
CREATE INDEX IF NOT EXISTS idx_users_profile_type ON public.users(profile_type);

-- 5) Add comments explaining profile_type usage
COMMENT ON COLUMN public.users.profile_type IS 'Profile type for "other" role users. Used to categorize specialized users created during onboarding.';
COMMENT ON TYPE public.profile_type IS 'Profile types for "other" role users: site_manager, engineer, accountant, receptionist, it';

-- 6) Update enum comment
COMMENT ON TYPE public.crm_role IS 'CRM role hierarchy including administrator, organization, hr, manager, agent, and other (specialized roles with profile types)';


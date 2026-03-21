-- Add onboarding-specific fields to users table
-- This migration adds resume_path, onboarding_status, and source fields for the HRMS onboarding system

-- 1) Create onboarding_status enum if it doesn't exist (it should exist from migration 054, but handle case where it doesn't)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'onboarding_status') THEN
    CREATE TYPE public.onboarding_status AS ENUM ('pending', 'in_progress', 'completed');
  END IF;
END $$;

-- 2) Update onboarding_status enum to include 'rejected' if not present
DO $$ BEGIN
  -- Check if 'rejected' value already exists
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum 
    WHERE enumlabel = 'rejected' 
    AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'onboarding_status')
  ) THEN
    ALTER TYPE public.onboarding_status ADD VALUE 'rejected';
  END IF;
END $$;

-- 3) Add onboarding fields to users table
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS resume_path text,
ADD COLUMN IF NOT EXISTS onboarding_status public.onboarding_status,
ADD COLUMN IF NOT EXISTS source text CHECK (source IN ('walk-in', 'referral', 'portal') OR source IS NULL);

-- 4) Create indexes for onboarding fields
CREATE INDEX IF NOT EXISTS idx_users_onboarding_status ON public.users(onboarding_status) WHERE onboarding_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_source ON public.users(source) WHERE source IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_resume_path ON public.users(resume_path) WHERE resume_path IS NOT NULL;

-- 5) Add comments
COMMENT ON COLUMN public.users.resume_path IS 'Path to resume file in Supabase Storage (hrms-documents bucket)';
COMMENT ON COLUMN public.users.onboarding_status IS 'Current onboarding status: pending, in_progress, completed, rejected';
COMMENT ON COLUMN public.users.source IS 'Source of candidate: walk-in, referral, portal';


-- Fix CallerDesk UNIQUE Constraint
-- This part is completely SAFE. It does NOT delete your Tata Tele configuration.
-- It only updates the "Unique Rule" to allow one config PER PLATFORM.

DO $$
BEGIN
  -- 1. Check if the 'calling_platform' column exists (it should, from migration 040)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'organization_tata_tele_config' 
    AND column_name = 'calling_platform'
  ) THEN
    RAISE EXCEPTION 'calling_platform column does not exist. Please run migration 040_add_callerdesk_support.sql first.';
  END IF;

  -- 2. Drop the OLD rule that only allowed ONE config per organization
  IF EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'organization_tata_tele_config_organization_id_key'
  ) THEN
    ALTER TABLE public.organization_tata_tele_config 
    DROP CONSTRAINT organization_tata_tele_config_organization_id_key;
  END IF;
  
  -- 3. Add the NEW rule that allows ONE config PER PLATFORM per organization
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'organization_tata_tele_config_org_platform_key'
  ) THEN
    ALTER TABLE public.organization_tata_tele_config 
    ADD CONSTRAINT organization_tata_tele_config_org_platform_key 
    UNIQUE (organization_id, calling_platform);
  END IF;

  -- 4. Add the callerdesk_token column to the users table
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'users' 
    AND column_name = 'callerdesk_token'
  ) THEN
    ALTER TABLE public.users 
    ADD COLUMN callerdesk_token text;
  END IF;

END $$;

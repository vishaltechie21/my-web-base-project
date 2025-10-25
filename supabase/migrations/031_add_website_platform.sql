-- Add 'website' as a valid platform option for ad_platform column
-- This allows leads to be tagged with 'website' as their source platform

-- Update the constraint for ad_accounts table to include 'website'
DO $$ 
BEGIN
  -- Drop existing constraint if it exists
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'chk_ad_accounts_platform') THEN
    ALTER TABLE public.ad_accounts DROP CONSTRAINT chk_ad_accounts_platform;
  END IF;
  
  -- Add new constraint with 'website' included
  ALTER TABLE public.ad_accounts 
  ADD CONSTRAINT chk_ad_accounts_platform 
  CHECK (platform IN ('google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads', 'snapchat_ads', 'website'));
END $$;

-- Update the constraint for ad_sync_logs table to include 'website'
DO $$ 
BEGIN
  -- Drop existing constraint if it exists
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'chk_ad_sync_logs_platform') THEN
    ALTER TABLE public.ad_sync_logs DROP CONSTRAINT chk_ad_sync_logs_platform;
  END IF;
  
  -- Add new constraint with 'website' included
  ALTER TABLE public.ad_sync_logs 
  ADD CONSTRAINT chk_ad_sync_logs_platform 
  CHECK (platform IN ('google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads', 'snapchat_ads', 'website'));
END $$;

-- Update the constraint for leads table to include 'website'
DO $$ 
BEGIN
  -- Drop existing constraint if it exists
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'chk_leads_ad_platform') THEN
    ALTER TABLE public.leads DROP CONSTRAINT chk_leads_ad_platform;
  END IF;
  
  -- Add new constraint with 'website' included
  ALTER TABLE public.leads 
  ADD CONSTRAINT chk_leads_ad_platform 
  CHECK (ad_platform IS NULL OR ad_platform IN ('google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads', 'snapchat_ads', 'website'));
END $$;

-- Add comment explaining the website platform option
COMMENT ON COLUMN public.leads.ad_platform IS 'Source platform for this lead - can be ad platform (google_ads, meta_ads, etc.) or website for direct website leads';

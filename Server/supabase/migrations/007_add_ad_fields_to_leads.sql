-- Ad Accounts Integration Tables
-- This migration creates generic tables to support multiple ad platforms (Google Ads, Meta Ads, LinkedIn Ads, etc.)

-- 1. Ad Accounts table - stores linked ad platform accounts
CREATE TABLE IF NOT EXISTS public.ad_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  platform text NOT NULL, -- 'google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', etc.
  account_id text NOT NULL, -- Platform's account ID (e.g., Google Ads Customer ID, Meta Ad Account ID)
  account_name text NOT NULL, -- Display name of the ad account
  platform_data jsonb DEFAULT '{}', -- Platform-specific data stored as JSON
  refresh_token text NOT NULL, -- OAuth2 refresh token for API access
  access_token text, -- OAuth2 access token (temporary)
  token_expires_at timestamptz, -- When the access token expires
  is_active boolean DEFAULT true,
  last_sync_at timestamptz, -- Last successful sync timestamp
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Ensure one account per user per platform per account_id
  UNIQUE(user_id, platform, account_id)
);

-- 2. Ad Sync Logs table - tracks sync operations for all platforms
CREATE TABLE IF NOT EXISTS public.ad_sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL REFERENCES public.ad_accounts(id) ON DELETE CASCADE,
  platform text NOT NULL, -- 'google_ads', 'meta_ads', etc.
  sync_type text NOT NULL, -- 'leads', 'campaigns', 'both'
  status text NOT NULL, -- 'success', 'error', 'partial'
  records_processed integer DEFAULT 0,
  records_imported integer DEFAULT 0,
  records_updated integer DEFAULT 0,
  error_message text,
  sync_started_at timestamptz NOT NULL DEFAULT now(),
  sync_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Add Google Ads specific fields to existing leads table
ALTER TABLE public.leads 
ADD COLUMN IF NOT EXISTS ad_platform text, -- 'google_ads', 'meta_ads', etc.
ADD COLUMN IF NOT EXISTS ad_campaign_id text, -- Platform's campaign ID
ADD COLUMN IF NOT EXISTS ad_lead_id text, -- Platform's lead ID
ADD COLUMN IF NOT EXISTS ad_keyword text, -- Keyword that triggered the ad
ADD COLUMN IF NOT EXISTS ad_network text, -- Ad network (GOOGLE_SEARCH, FACEBOOK_FEED, etc.)
ADD COLUMN IF NOT EXISTS ad_device text, -- Device type (MOBILE, DESKTOP, TABLET)
ADD COLUMN IF NOT EXISTS ad_click_id text; -- Platform's click ID (GCLID, FBID, etc.)

-- 4. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_ad_accounts_user_id ON public.ad_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_platform ON public.ad_accounts(platform);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_account_id ON public.ad_accounts(account_id);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_is_active ON public.ad_accounts(is_active);
CREATE INDEX IF NOT EXISTS idx_ad_sync_logs_account_id ON public.ad_sync_logs(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_ad_sync_logs_platform ON public.ad_sync_logs(platform);
CREATE INDEX IF NOT EXISTS idx_ad_sync_logs_created_at ON public.ad_sync_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_leads_ad_platform ON public.leads(ad_platform);
CREATE INDEX IF NOT EXISTS idx_leads_ad_campaign_id ON public.leads(ad_campaign_id);
CREATE INDEX IF NOT EXISTS idx_leads_ad_lead_id ON public.leads(ad_lead_id);

-- 5. Create updated_at triggers
CREATE OR REPLACE FUNCTION public.fn_touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

-- Apply updated_at trigger to ad_accounts table
DROP TRIGGER IF EXISTS trg_ad_accounts_touch_updated_at ON public.ad_accounts;
CREATE TRIGGER trg_ad_accounts_touch_updated_at
  BEFORE UPDATE ON public.ad_accounts
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- 6. Add constraints for platform values (if they don't exist)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'chk_ad_accounts_platform') THEN
    ALTER TABLE public.ad_accounts 
    ADD CONSTRAINT chk_ad_accounts_platform 
    CHECK (platform IN ('google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads', 'snapchat_ads'));
  END IF;
END $$;

DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'chk_ad_sync_logs_platform') THEN
    ALTER TABLE public.ad_sync_logs 
    ADD CONSTRAINT chk_ad_sync_logs_platform 
    CHECK (platform IN ('google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads', 'snapchat_ads'));
  END IF;
END $$;

DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'chk_ad_sync_logs_sync_type') THEN
    ALTER TABLE public.ad_sync_logs 
    ADD CONSTRAINT chk_ad_sync_logs_sync_type 
    CHECK (sync_type IN ('leads', 'campaigns', 'both'));
  END IF;
END $$;

DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'chk_ad_sync_logs_status') THEN
    ALTER TABLE public.ad_sync_logs 
    ADD CONSTRAINT chk_ad_sync_logs_status 
    CHECK (status IN ('success', 'error', 'partial'));
  END IF;
END $$;

DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'chk_leads_ad_platform') THEN
    ALTER TABLE public.leads 
    ADD CONSTRAINT chk_leads_ad_platform 
    CHECK (ad_platform IS NULL OR ad_platform IN ('google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads', 'snapchat_ads'));
  END IF;
END $$;

-- 8. Add helpful comments
COMMENT ON TABLE public.ad_accounts IS 'Stores linked ad platform accounts for lead import functionality';
COMMENT ON TABLE public.ad_sync_logs IS 'Tracks sync operations and logs for ad platform integrations';
COMMENT ON COLUMN public.ad_accounts.platform IS 'Ad platform identifier (google_ads, meta_ads, linkedin_ads, etc.)';
COMMENT ON COLUMN public.ad_accounts.account_id IS 'Platform-specific account identifier';
COMMENT ON COLUMN public.ad_accounts.platform_data IS 'Platform-specific data stored as JSON (currency, timezone, etc.)';
COMMENT ON COLUMN public.leads.ad_platform IS 'Source ad platform for this lead';
COMMENT ON COLUMN public.leads.ad_campaign_id IS 'Campaign ID from the ad platform';
COMMENT ON COLUMN public.leads.ad_lead_id IS 'Lead ID from the ad platform';
COMMENT ON COLUMN public.leads.ad_keyword IS 'Keyword that triggered the ad';
COMMENT ON COLUMN public.leads.ad_click_id IS 'Platform click ID for tracking (GCLID, FBID, etc.)';

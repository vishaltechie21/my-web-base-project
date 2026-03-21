-- Add Meta Ads manual configuration columns to existing ad_accounts table
-- This allows manual Meta Ads setup alongside OAuth2 integrations
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- 1. Add Meta Ads specific columns
ALTER TABLE public.ad_accounts
ADD COLUMN IF NOT EXISTS app_id text,
ADD COLUMN IF NOT EXISTS app_secret text,
ADD COLUMN IF NOT EXISTS page_id text,
ADD COLUMN IF NOT EXISTS page_token text;
-- 2. Make refresh_token optional for manual configurations
ALTER TABLE public.ad_accounts
ALTER COLUMN refresh_token DROP NOT NULL;

-- 4. Add helpful comments
COMMENT ON COLUMN public.ad_accounts.app_id IS 'Meta Ads App ID for manual configuration';
COMMENT ON COLUMN public.ad_accounts.app_secret IS 'Meta Ads App Secret for manual configuration';
COMMENT ON COLUMN public.ad_accounts.page_id IS 'Facebook Page ID for Meta Ads';
COMMENT ON COLUMN public.ad_accounts.page_token IS 'Facebook Page Access Token for Meta Ads';
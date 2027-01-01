-- 029_ad_accounts.sql
-- CRM: table ad_accounts

BEGIN;

CREATE TABLE IF NOT EXISTS public.ad_accounts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  platform text NOT NULL,
  account_id text NOT NULL,
  account_name text NOT NULL,
  platform_data jsonb DEFAULT '{}'::jsonb,
  refresh_token text,
  access_token text,
  token_expires_at timestamptz,
  is_active boolean DEFAULT true,
  last_sync_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  app_id text,
  app_secret text,
  page_id text,
  page_token text,
  rule_id uuid,
  CONSTRAINT ad_accounts_pkey PRIMARY KEY (id),
  CONSTRAINT ad_accounts_user_id_platform_account_id_key UNIQUE (user_id, platform, account_id),
  CONSTRAINT chk_ad_accounts_platform CHECK (platform IN (
    'google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads',
    'snapchat_ads', 'website'
  )),
  CONSTRAINT chk_meta_ads_manual_config CHECK (platform <> 'meta_ads' OR (app_id IS NOT NULL AND app_secret IS NOT NULL AND page_id IS NOT NULL AND page_token IS NOT NULL)),
  CONSTRAINT ad_accounts_rule_id_fkey FOREIGN KEY (rule_id) REFERENCES public.assignment_rules(id) ON DELETE SET NULL,
  CONSTRAINT ad_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ad_accounts_user_id ON public.ad_accounts (user_id);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_platform ON public.ad_accounts (platform);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_account_id ON public.ad_accounts (account_id);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_is_active ON public.ad_accounts (is_active);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_rule_id ON public.ad_accounts (rule_id);

CREATE OR REPLACE TRIGGER trg_ad_accounts_touch_updated_at BEFORE UPDATE ON public.ad_accounts
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

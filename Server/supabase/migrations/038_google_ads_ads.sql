-- 038_google_ads_ads.sql
-- CRM: table google_ads_ads

BEGIN;

CREATE TABLE IF NOT EXISTS public.google_ads_ads (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL,
  ad_group_id text NOT NULL,
  campaign_id text NOT NULL,
  ad_id text NOT NULL,
  ad_type text NOT NULL,
  status text NOT NULL,
  headlines jsonb,
  descriptions jsonb,
  final_urls jsonb,
  impressions bigint DEFAULT 0,
  clicks bigint DEFAULT 0,
  cost_micros bigint DEFAULT 0,
  conversions numeric DEFAULT 0,
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT google_ads_ads_pkey PRIMARY KEY (id),
  CONSTRAINT google_ads_ads_ad_account_id_ad_id_key UNIQUE (ad_account_id, ad_id),
  CONSTRAINT google_ads_ads_ad_account_id_fkey FOREIGN KEY (ad_account_id) REFERENCES public.ad_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ads_ad_group ON public.google_ads_ads (ad_group_id);
CREATE INDEX IF NOT EXISTS idx_ads_campaign ON public.google_ads_ads (campaign_id);
CREATE INDEX IF NOT EXISTS idx_ads_ad_account ON public.google_ads_ads (ad_account_id);

COMMIT;

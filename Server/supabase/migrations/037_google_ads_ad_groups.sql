-- 037_google_ads_ad_groups.sql
-- CRM: table google_ads_ad_groups

BEGIN;

CREATE TABLE IF NOT EXISTS public.google_ads_ad_groups (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL,
  campaign_id text NOT NULL,
  ad_group_id text NOT NULL,
  ad_group_name text NOT NULL,
  status text NOT NULL,
  type text,
  cpc_bid_micros bigint,
  impressions bigint DEFAULT 0,
  clicks bigint DEFAULT 0,
  cost_micros bigint DEFAULT 0,
  conversions numeric DEFAULT 0,
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT google_ads_ad_groups_pkey PRIMARY KEY (id),
  CONSTRAINT google_ads_ad_groups_ad_account_id_ad_group_id_key UNIQUE (ad_account_id, ad_group_id),
  CONSTRAINT google_ads_ad_groups_ad_account_id_fkey FOREIGN KEY (ad_account_id) REFERENCES public.ad_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ad_groups_campaign ON public.google_ads_ad_groups (campaign_id);
CREATE INDEX IF NOT EXISTS idx_ad_groups_ad_account ON public.google_ads_ad_groups (ad_account_id);

COMMIT;

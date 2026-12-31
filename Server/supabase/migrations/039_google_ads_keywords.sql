-- 039_google_ads_keywords.sql
-- CRM: table google_ads_keywords

BEGIN;

CREATE TABLE IF NOT EXISTS public.google_ads_keywords (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL,
  ad_group_id text NOT NULL,
  campaign_id text NOT NULL,
  criterion_id text NOT NULL,
  keyword_text text NOT NULL,
  match_type text NOT NULL,
  status text NOT NULL,
  cpc_bid_micros bigint,
  quality_score integer,
  impressions bigint DEFAULT 0,
  clicks bigint DEFAULT 0,
  cost_micros bigint DEFAULT 0,
  conversions numeric DEFAULT 0,
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT google_ads_keywords_pkey PRIMARY KEY (id),
  CONSTRAINT google_ads_keywords_ad_account_id_criterion_id_key UNIQUE (ad_account_id, criterion_id),
  CONSTRAINT google_ads_keywords_ad_account_id_fkey FOREIGN KEY (ad_account_id) REFERENCES public.ad_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_keywords_ad_group ON public.google_ads_keywords (ad_group_id);
CREATE INDEX IF NOT EXISTS idx_keywords_campaign ON public.google_ads_keywords (campaign_id);
CREATE INDEX IF NOT EXISTS idx_keywords_ad_account ON public.google_ads_keywords (ad_account_id);

COMMIT;

-- 036_google_ads_campaigns.sql
-- CRM: table google_ads_campaigns

BEGIN;

CREATE TABLE IF NOT EXISTS public.google_ads_campaigns (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL,
  campaign_id text NOT NULL,
  campaign_name text NOT NULL,
  status text NOT NULL,
  campaign_type text NOT NULL,
  budget_amount_micros bigint,
  budget_type text,
  bidding_strategy_type text,
  start_date text,
  end_date text,
  target_cpa_micros bigint,
  target_roas numeric,
  impressions bigint DEFAULT 0,
  clicks bigint DEFAULT 0,
  cost_micros bigint DEFAULT 0,
  conversions numeric DEFAULT 0,
  conversions_value numeric DEFAULT 0,
  ctr numeric DEFAULT 0,
  average_cpc_micros bigint DEFAULT 0,
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT google_ads_campaigns_pkey PRIMARY KEY (id),
  CONSTRAINT google_ads_campaigns_ad_account_id_campaign_id_key UNIQUE (ad_account_id, campaign_id),
  CONSTRAINT google_ads_campaigns_ad_account_id_fkey FOREIGN KEY (ad_account_id) REFERENCES public.ad_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_campaigns_ad_account ON public.google_ads_campaigns (ad_account_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON public.google_ads_campaigns (status);
CREATE INDEX IF NOT EXISTS idx_campaigns_type ON public.google_ads_campaigns (campaign_type);

COMMIT;

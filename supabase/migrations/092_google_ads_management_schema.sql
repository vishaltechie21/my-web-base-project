-- Google Ads Management Schema
-- This migration creates tables to cache Google Ads data for performance and API efficiency

-- Campaign cache table
CREATE TABLE IF NOT EXISTS public.google_ads_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL REFERENCES public.ad_accounts(id) ON DELETE CASCADE,
  campaign_id text NOT NULL,
  campaign_name text NOT NULL,
  status text NOT NULL, -- ENABLED, PAUSED, REMOVED
  campaign_type text NOT NULL, -- SEARCH, DISPLAY, SHOPPING, PERFORMANCE_MAX, VIDEO
  budget_amount_micros bigint,
  budget_type text,
  bidding_strategy_type text,
  start_date text,
  end_date text,
  target_cpa_micros bigint,
  target_roas numeric,
  -- Performance metrics (last 30 days)
  impressions bigint DEFAULT 0,
  clicks bigint DEFAULT 0,
  cost_micros bigint DEFAULT 0,
  conversions numeric DEFAULT 0,
  conversions_value numeric DEFAULT 0,
  ctr numeric DEFAULT 0,
  average_cpc_micros bigint DEFAULT 0,
  -- Metadata
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(ad_account_id, campaign_id)
);

-- Ad group cache table
CREATE TABLE IF NOT EXISTS public.google_ads_ad_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL REFERENCES public.ad_accounts(id) ON DELETE CASCADE,
  campaign_id text NOT NULL,
  ad_group_id text NOT NULL,
  ad_group_name text NOT NULL,
  status text NOT NULL,
  type text, -- SEARCH_STANDARD, DISPLAY_STANDARD, etc.
  cpc_bid_micros bigint,
  -- Performance metrics
  impressions bigint DEFAULT 0,
  clicks bigint DEFAULT 0,
  cost_micros bigint DEFAULT 0,
  conversions numeric DEFAULT 0,
  -- Metadata
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(ad_account_id, ad_group_id)
);

-- Keyword cache table
CREATE TABLE IF NOT EXISTS public.google_ads_keywords (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL REFERENCES public.ad_accounts(id) ON DELETE CASCADE,
  ad_group_id text NOT NULL,
  campaign_id text NOT NULL,
  criterion_id text NOT NULL,
  keyword_text text NOT NULL,
  match_type text NOT NULL, -- EXACT, PHRASE, BROAD
  status text NOT NULL,
  cpc_bid_micros bigint,
  quality_score integer,
  -- Performance metrics
  impressions bigint DEFAULT 0,
  clicks bigint DEFAULT 0,
  cost_micros bigint DEFAULT 0,
  conversions numeric DEFAULT 0,
  -- Metadata
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(ad_account_id, criterion_id)
);

-- Ad cache table
CREATE TABLE IF NOT EXISTS public.google_ads_ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL REFERENCES public.ad_accounts(id) ON DELETE CASCADE,
  ad_group_id text NOT NULL,
  campaign_id text NOT NULL,
  ad_id text NOT NULL,
  ad_type text NOT NULL, -- RESPONSIVE_SEARCH_AD, DISPLAY_AD, etc.
  status text NOT NULL,
  headlines jsonb, -- Array of headline objects
  descriptions jsonb, -- Array of description objects
  final_urls jsonb, -- Array of URLs
  -- Performance metrics
  impressions bigint DEFAULT 0,
  clicks bigint DEFAULT 0,
  cost_micros bigint DEFAULT 0,
  conversions numeric DEFAULT 0,
  -- Metadata
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(ad_account_id, ad_id)
);

-- Conversion action cache table
CREATE TABLE IF NOT EXISTS public.google_ads_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL REFERENCES public.ad_accounts(id) ON DELETE CASCADE,
  conversion_action_id text NOT NULL,
  conversion_action_name text NOT NULL,
  conversion_type text NOT NULL,
  category text,
  status text NOT NULL,
  default_value numeric,
  default_currency_code text,
  -- Metadata
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(ad_account_id, conversion_action_id)
);

-- Sync history tracking table
CREATE TABLE IF NOT EXISTS public.google_ads_sync_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL REFERENCES public.ad_accounts(id) ON DELETE CASCADE,
  sync_type text NOT NULL, -- campaigns, ad_groups, keywords, ads, conversions, performance
  status text NOT NULL, -- in_progress, completed, failed
  records_synced integer DEFAULT 0,
  error_message text,
  started_at timestamptz DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_campaigns_ad_account ON public.google_ads_campaigns(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON public.google_ads_campaigns(status);
CREATE INDEX IF NOT EXISTS idx_campaigns_type ON public.google_ads_campaigns(campaign_type);
CREATE INDEX IF NOT EXISTS idx_ad_groups_campaign ON public.google_ads_ad_groups(campaign_id);
CREATE INDEX IF NOT EXISTS idx_ad_groups_ad_account ON public.google_ads_ad_groups(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_keywords_ad_group ON public.google_ads_keywords(ad_group_id);
CREATE INDEX IF NOT EXISTS idx_keywords_campaign ON public.google_ads_keywords(campaign_id);
CREATE INDEX IF NOT EXISTS idx_keywords_ad_account ON public.google_ads_keywords(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_ads_ad_group ON public.google_ads_ads(ad_group_id);
CREATE INDEX IF NOT EXISTS idx_ads_campaign ON public.google_ads_ads(campaign_id);
CREATE INDEX IF NOT EXISTS idx_ads_ad_account ON public.google_ads_ads(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_conversions_ad_account ON public.google_ads_conversions(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_sync_history_account ON public.google_ads_sync_history(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_sync_history_created ON public.google_ads_sync_history(created_at DESC);

-- Comments for documentation
COMMENT ON TABLE public.google_ads_campaigns IS 'Cached Google Ads campaign data with performance metrics';
COMMENT ON TABLE public.google_ads_ad_groups IS 'Cached Google Ads ad group data with performance metrics';
COMMENT ON TABLE public.google_ads_keywords IS 'Cached Google Ads keyword data with performance metrics';
COMMENT ON TABLE public.google_ads_ads IS 'Cached Google Ads ad data with performance metrics';
COMMENT ON TABLE public.google_ads_conversions IS 'Cached Google Ads conversion action data';
COMMENT ON TABLE public.google_ads_sync_history IS 'Tracks Google Ads sync operations and status';

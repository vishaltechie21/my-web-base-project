create table public.google_ads_campaigns (
  id uuid not null default gen_random_uuid (),
  ad_account_id uuid not null,
  campaign_id text not null,
  campaign_name text not null,
  status text not null,
  campaign_type text not null,
  budget_amount_micros bigint null,
  budget_type text null,
  bidding_strategy_type text null,
  start_date text null,
  end_date text null,
  target_cpa_micros bigint null,
  target_roas numeric null,
  impressions bigint null default 0,
  clicks bigint null default 0,
  cost_micros bigint null default 0,
  conversions numeric null default 0,
  conversions_value numeric null default 0,
  ctr numeric null default 0,
  average_cpc_micros bigint null default 0,
  last_synced_at timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint google_ads_campaigns_pkey primary key (id),
  constraint google_ads_campaigns_ad_account_id_campaign_id_key unique (ad_account_id, campaign_id),
  constraint google_ads_campaigns_ad_account_id_fkey foreign KEY (ad_account_id) references ad_accounts (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_campaigns_ad_account on public.google_ads_campaigns using btree (ad_account_id) TABLESPACE pg_default;

create index IF not exists idx_campaigns_status on public.google_ads_campaigns using btree (status) TABLESPACE pg_default;

create index IF not exists idx_campaigns_type on public.google_ads_campaigns using btree (campaign_type) TABLESPACE pg_default;
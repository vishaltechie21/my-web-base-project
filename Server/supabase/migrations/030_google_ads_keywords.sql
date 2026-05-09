create table public.google_ads_keywords (
  id uuid not null default gen_random_uuid (),
  ad_account_id uuid not null,
  ad_group_id text not null,
  campaign_id text not null,
  criterion_id text not null,
  keyword_text text not null,
  match_type text not null,
  status text not null,
  cpc_bid_micros bigint null,
  quality_score integer null,
  impressions bigint null default 0,
  clicks bigint null default 0,
  cost_micros bigint null default 0,
  conversions numeric null default 0,
  last_synced_at timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint google_ads_keywords_pkey primary key (id),
  constraint google_ads_keywords_ad_account_id_criterion_id_key unique (ad_account_id, criterion_id),
  constraint google_ads_keywords_ad_account_id_fkey foreign KEY (ad_account_id) references ad_accounts (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_keywords_ad_group on public.google_ads_keywords using btree (ad_group_id) TABLESPACE pg_default;

create index IF not exists idx_keywords_campaign on public.google_ads_keywords using btree (campaign_id) TABLESPACE pg_default;

create index IF not exists idx_keywords_ad_account on public.google_ads_keywords using btree (ad_account_id) TABLESPACE pg_default;
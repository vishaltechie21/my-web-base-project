create table public.google_ads_ads (
  id uuid not null default gen_random_uuid (),
  ad_account_id uuid not null,
  ad_group_id text not null,
  campaign_id text not null,
  ad_id text not null,
  ad_type text not null,
  status text not null,
  headlines jsonb null,
  descriptions jsonb null,
  final_urls jsonb null,
  impressions bigint null default 0,
  clicks bigint null default 0,
  cost_micros bigint null default 0,
  conversions numeric null default 0,
  last_synced_at timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint google_ads_ads_pkey primary key (id),
  constraint google_ads_ads_ad_account_id_ad_id_key unique (ad_account_id, ad_id),
  constraint google_ads_ads_ad_account_id_fkey foreign KEY (ad_account_id) references ad_accounts (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_ads_ad_group on public.google_ads_ads using btree (ad_group_id) TABLESPACE pg_default;

create index IF not exists idx_ads_campaign on public.google_ads_ads using btree (campaign_id) TABLESPACE pg_default;

create index IF not exists idx_ads_ad_account on public.google_ads_ads using btree (ad_account_id) TABLESPACE pg_default;
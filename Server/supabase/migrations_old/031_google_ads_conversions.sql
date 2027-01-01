create table public.google_ads_conversions (
  id uuid not null default gen_random_uuid (),
  ad_account_id uuid not null,
  conversion_action_id text not null,
  conversion_action_name text not null,
  conversion_type text not null,
  category text null,
  status text not null,
  default_value numeric null,
  default_currency_code text null,
  last_synced_at timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint google_ads_conversions_pkey primary key (id),
  constraint google_ads_conversions_ad_account_id_conversion_action_id_key unique (ad_account_id, conversion_action_id),
  constraint google_ads_conversions_ad_account_id_fkey foreign KEY (ad_account_id) references ad_accounts (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_conversions_ad_account on public.google_ads_conversions using btree (ad_account_id) TABLESPACE pg_default;
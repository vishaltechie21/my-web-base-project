create table public.google_ads_sync_history (
  id uuid not null default gen_random_uuid (),
  ad_account_id uuid not null,
  sync_type text not null,
  status text not null,
  records_synced integer null default 0,
  error_message text null,
  started_at timestamp with time zone null default now(),
  completed_at timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  constraint google_ads_sync_history_pkey primary key (id),
  constraint google_ads_sync_history_ad_account_id_fkey foreign KEY (ad_account_id) references ad_accounts (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_sync_history_account on public.google_ads_sync_history using btree (ad_account_id) TABLESPACE pg_default;

create index IF not exists idx_sync_history_created on public.google_ads_sync_history using btree (created_at desc) TABLESPACE pg_default;
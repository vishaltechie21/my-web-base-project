create table public.ad_sync_logs (
  id uuid not null default gen_random_uuid (),
  ad_account_id uuid not null,
  platform text not null,
  sync_type text not null,
  status text not null,
  records_processed integer null default 0,
  records_imported integer null default 0,
  records_updated integer null default 0,
  error_message text null,
  sync_started_at timestamp with time zone not null default now(),
  sync_completed_at timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  constraint ad_sync_logs_pkey primary key (id),
  constraint ad_sync_logs_ad_account_id_fkey foreign KEY (ad_account_id) references ad_accounts (id) on delete CASCADE,
  constraint chk_ad_sync_logs_platform check (
    (
      platform = any (
        array[
          'google_ads'::text,
          'meta_ads'::text,
          'linkedin_ads'::text,
          'twitter_ads'::text,
          'tiktok_ads'::text,
          'pinterest_ads'::text,
          'snapchat_ads'::text,
          'website'::text
        ]
      )
    )
  ),
  constraint chk_ad_sync_logs_status check (
    (
      status = any (
        array['success'::text, 'error'::text, 'partial'::text]
      )
    )
  ),
  constraint chk_ad_sync_logs_sync_type check (
    (
      sync_type = any (
        array['leads'::text, 'campaigns'::text, 'both'::text]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_ad_sync_logs_account_id on public.ad_sync_logs using btree (ad_account_id) TABLESPACE pg_default;

create index IF not exists idx_ad_sync_logs_platform on public.ad_sync_logs using btree (platform) TABLESPACE pg_default;

create index IF not exists idx_ad_sync_logs_created_at on public.ad_sync_logs using btree (created_at) TABLESPACE pg_default;
create table public.ad_accounts (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  platform text not null,
  account_id text not null,
  account_name text not null,
  platform_data jsonb null default '{}'::jsonb,
  refresh_token text null,
  access_token text null,
  token_expires_at timestamp with time zone null,
  is_active boolean null default true,
  last_sync_at timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  app_id text null,
  app_secret text null,
  page_id text null,
  page_token text null,
  rule_id uuid null,
  constraint ad_accounts_pkey primary key (id),
  constraint ad_accounts_user_id_platform_account_id_key unique (user_id, platform, account_id),
  constraint ad_accounts_rule_id_fkey foreign KEY (rule_id) references assignment_rules (id) on delete set null,
  constraint ad_accounts_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE,
  constraint chk_ad_accounts_platform check (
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
  constraint chk_meta_ads_manual_config check (
    (
      (platform <> 'meta_ads'::text)
      or (
        (app_id is not null)
        and (app_secret is not null)
        and (page_id is not null)
        and (page_token is not null)
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_ad_accounts_user_id on public.ad_accounts using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_ad_accounts_platform on public.ad_accounts using btree (platform) TABLESPACE pg_default;

create index IF not exists idx_ad_accounts_account_id on public.ad_accounts using btree (account_id) TABLESPACE pg_default;

create index IF not exists idx_ad_accounts_is_active on public.ad_accounts using btree (is_active) TABLESPACE pg_default;

create index IF not exists idx_ad_accounts_rule_id on public.ad_accounts using btree (rule_id) TABLESPACE pg_default;

create trigger trg_ad_accounts_touch_updated_at BEFORE
update on ad_accounts for EACH row
execute FUNCTION fn_touch_updated_at ();
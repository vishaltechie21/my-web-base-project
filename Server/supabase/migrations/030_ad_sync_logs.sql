-- 030_ad_sync_logs.sql
-- CRM: table ad_sync_logs

BEGIN;

CREATE TABLE IF NOT EXISTS public.ad_sync_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL,
  platform text NOT NULL,
  sync_type text NOT NULL,
  status text NOT NULL,
  records_processed integer DEFAULT 0,
  records_imported integer DEFAULT 0,
  records_updated integer DEFAULT 0,
  error_message text,
  sync_started_at timestamptz NOT NULL DEFAULT now(),
  sync_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ad_sync_logs_pkey PRIMARY KEY (id),
  CONSTRAINT chk_ad_sync_logs_platform CHECK (platform IN (
    'google_ads', 'meta_ads', 'linkedin_ads', 'twitter_ads', 'tiktok_ads', 'pinterest_ads',
    'snapchat_ads', 'website'
  )),
  CONSTRAINT chk_ad_sync_logs_status CHECK (status IN ('success', 'error', 'partial')),
  CONSTRAINT chk_ad_sync_logs_sync_type CHECK (sync_type IN ('leads', 'campaigns', 'both')),
  CONSTRAINT ad_sync_logs_ad_account_id_fkey FOREIGN KEY (ad_account_id) REFERENCES public.ad_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ad_sync_logs_account_id ON public.ad_sync_logs (ad_account_id);
CREATE INDEX IF NOT EXISTS idx_ad_sync_logs_platform ON public.ad_sync_logs (platform);
CREATE INDEX IF NOT EXISTS idx_ad_sync_logs_created_at ON public.ad_sync_logs (created_at);

COMMIT;

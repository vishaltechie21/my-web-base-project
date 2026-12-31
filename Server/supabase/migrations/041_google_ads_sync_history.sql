-- 041_google_ads_sync_history.sql
-- CRM: table google_ads_sync_history

BEGIN;

CREATE TABLE IF NOT EXISTS public.google_ads_sync_history (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL,
  sync_type text NOT NULL,
  status text NOT NULL,
  records_synced integer DEFAULT 0,
  error_message text,
  started_at timestamptz DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT google_ads_sync_history_pkey PRIMARY KEY (id),
  CONSTRAINT google_ads_sync_history_ad_account_id_fkey FOREIGN KEY (ad_account_id) REFERENCES public.ad_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sync_history_account ON public.google_ads_sync_history (ad_account_id);
CREATE INDEX IF NOT EXISTS idx_sync_history_created ON public.google_ads_sync_history (created_at DESC);

COMMIT;

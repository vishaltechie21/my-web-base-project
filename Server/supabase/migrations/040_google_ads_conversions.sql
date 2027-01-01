-- 040_google_ads_conversions.sql
-- CRM: table google_ads_conversions

BEGIN;

CREATE TABLE IF NOT EXISTS public.google_ads_conversions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ad_account_id uuid NOT NULL,
  conversion_action_id text NOT NULL,
  conversion_action_name text NOT NULL,
  conversion_type text NOT NULL,
  category text,
  status text NOT NULL,
  default_value numeric,
  default_currency_code text,
  last_synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT google_ads_conversions_pkey PRIMARY KEY (id),
  CONSTRAINT google_ads_conversions_ad_account_id_conversion_action_id_key UNIQUE (ad_account_id, conversion_action_id),
  CONSTRAINT google_ads_conversions_ad_account_id_fkey FOREIGN KEY (ad_account_id) REFERENCES public.ad_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_conversions_ad_account ON public.google_ads_conversions (ad_account_id);

COMMIT;

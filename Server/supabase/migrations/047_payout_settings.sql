-- 047_payout_settings.sql
-- CRM: table payout_settings

BEGIN;

CREATE TABLE IF NOT EXISTS public.payout_settings (
  user_id uuid NOT NULL,
  account_holder text,
  bank_name text,
  account_number text,
  ifsc_code text,
  upi_id text,
  auto_payout boolean DEFAULT true,
  verification_status text DEFAULT 'pending',
  verified_at timestamptz,
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  CONSTRAINT payout_settings_pkey PRIMARY KEY (user_id),
  CONSTRAINT payout_settings_verification_status_check CHECK (verification_status IN ('pending', 'verified', 'rejected'))
);

COMMIT;

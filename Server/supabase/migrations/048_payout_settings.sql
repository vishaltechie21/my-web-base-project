create table public.payout_settings (
  user_id uuid not null,
  account_holder text null,
  bank_name text null,
  account_number text null,
  ifsc_code text null,
  upi_id text null,
  auto_payout boolean null default true,
  verification_status text null default 'pending'::text,
  verified_at timestamp with time zone null,
  updated_at timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  constraint payout_settings_pkey primary key (user_id),
  constraint payout_settings_verification_status_check check (
    (
      verification_status = any (
        array[
          'pending'::text,
          'verified'::text,
          'rejected'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;
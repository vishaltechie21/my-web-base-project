-- 114_acc_counters.sql
-- Accounts: table acc_counters

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_counters (
  organization_id uuid NOT NULL,
  voucher_type text NOT NULL,
  financial_year text NOT NULL,
  last_value bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_counters_pkey PRIMARY KEY (organization_id, voucher_type, financial_year),
  CONSTRAINT acc_counters_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

ALTER TABLE public.acc_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_counters_org_policy" ON public.acc_counters;
CREATE POLICY "acc_counters_org_policy" ON public.acc_counters FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMENT ON TABLE public.acc_counters IS 'Per-organization atomic sequence counter for Accounts voucher numbers.';

COMMIT;

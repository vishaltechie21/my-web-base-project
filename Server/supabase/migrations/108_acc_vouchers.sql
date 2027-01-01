-- 108_acc_vouchers.sql
-- Accounts: table acc_vouchers

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_vouchers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  voucher_type text NOT NULL,
  voucher_no text NOT NULL,
  voucher_date date NOT NULL DEFAULT CURRENT_DATE,
  effective_date date NOT NULL DEFAULT CURRENT_DATE,
  -- e.g. '2026-27'
  financial_year text NOT NULL,
  party_ledger_id uuid,
  total_amount numeric(16,2) NOT NULL DEFAULT 0.00,
  tax_amount numeric(16,2) NOT NULL DEFAULT 0.00,
  round_off numeric(8,2) NOT NULL DEFAULT 0.00,
  currency text NOT NULL DEFAULT 'INR',
  exchange_rate numeric(12,6) NOT NULL DEFAULT 1.000000,
  status text NOT NULL DEFAULT 'posted',
  -- Invoice no, Cheque no, or UTR
  reference_no text,
  reference_date date,
  narration text,
  -- e.g. e-way bill, IRN, billing address, ship-to, terms
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_cancelled boolean NOT NULL DEFAULT false,
  cancelled_reason text,
  cancelled_at timestamptz,
  cancelled_by uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  source_module text NOT NULL DEFAULT 'manual',
  source_entity_type text,
  source_entity_id uuid,
  CONSTRAINT acc_vouchers_pkey PRIMARY KEY (id),
  CONSTRAINT acc_vouchers_org_no_type_key UNIQUE (organization_id, voucher_type, voucher_no),
  CONSTRAINT acc_vouchers_voucher_type_check CHECK (voucher_type IN (
    'payment', 'receipt', 'contra', 'journal', 'cheque_return', 'reversing_journal', 'memorandum',
    'sales_invoice', 'credit_note', 'sales_debit_note', 'purchase_invoice', 'debit_note'
  )),
  CONSTRAINT acc_vouchers_status_check CHECK (status IN ('draft', 'pending_approval', 'posted', 'cancelled')),
  CONSTRAINT acc_vouchers_source_module_check CHECK (source_module IN ('manual', 'crm', 'hrms', 'hospital', 'factory')),
  CONSTRAINT acc_vouchers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT acc_vouchers_party_ledger_id_fkey FOREIGN KEY (party_ledger_id) REFERENCES public.acc_ledgers(id) ON DELETE SET NULL,
  CONSTRAINT acc_vouchers_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT acc_vouchers_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_acc_vouchers_org_date ON public.acc_vouchers (organization_id, voucher_date DESC);
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_type ON public.acc_vouchers (organization_id, voucher_type);
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_status ON public.acc_vouchers (organization_id, status);
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_fy ON public.acc_vouchers (organization_id, financial_year);
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_party ON public.acc_vouchers (party_ledger_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_acc_vouchers_source_idempotency ON public.acc_vouchers (organization_id, source_module, source_entity_type, source_entity_id)
  WHERE source_entity_id IS NOT NULL AND is_cancelled = false;
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_source_lookup ON public.acc_vouchers (organization_id, source_module, voucher_date DESC);

ALTER TABLE public.acc_vouchers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_vouchers_org_policy" ON public.acc_vouchers;
CREATE POLICY "acc_vouchers_org_policy" ON public.acc_vouchers FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

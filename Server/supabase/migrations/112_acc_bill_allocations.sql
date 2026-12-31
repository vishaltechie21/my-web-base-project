-- 112_acc_bill_allocations.sql
-- Accounts: table acc_bill_allocations

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_bill_allocations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  voucher_id uuid NOT NULL,
  voucher_line_id uuid,
  party_ledger_id uuid NOT NULL,
  ref_type text NOT NULL,
  ref_no text NOT NULL,
  due_date date,
  allocated_amount numeric(16,2) NOT NULL DEFAULT 0.00,
  dr_cr text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_bill_allocations_pkey PRIMARY KEY (id),
  CONSTRAINT acc_bill_allocations_ref_type_check CHECK (ref_type IN ('new_ref', 'agst_ref', 'advance', 'on_account')),
  CONSTRAINT acc_bill_allocations_dr_cr_check CHECK (dr_cr IN ('DR', 'CR')),
  CONSTRAINT acc_bill_allocations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT acc_bill_allocations_voucher_id_fkey FOREIGN KEY (voucher_id) REFERENCES public.acc_vouchers(id) ON DELETE CASCADE,
  CONSTRAINT acc_bill_allocations_voucher_line_id_fkey FOREIGN KEY (voucher_line_id) REFERENCES public.acc_voucher_lines(id) ON DELETE CASCADE,
  CONSTRAINT acc_bill_allocations_party_ledger_id_fkey FOREIGN KEY (party_ledger_id) REFERENCES public.acc_ledgers(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_acc_ba_party_ref ON public.acc_bill_allocations (organization_id, party_ledger_id, ref_no);
CREATE INDEX IF NOT EXISTS idx_acc_ba_voucher ON public.acc_bill_allocations (voucher_id);

ALTER TABLE public.acc_bill_allocations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_bill_allocations_policy" ON public.acc_bill_allocations;
CREATE POLICY "acc_bill_allocations_policy" ON public.acc_bill_allocations FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

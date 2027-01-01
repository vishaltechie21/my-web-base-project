-- 109_acc_bank_transactions.sql
-- Accounts: table acc_bank_transactions

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_bank_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  bank_ledger_id uuid NOT NULL,
  transaction_date date NOT NULL,
  value_date date,
  cheque_ref_no text,
  description text NOT NULL,
  withdrawal_amount numeric(16,2) NOT NULL DEFAULT 0.00,
  deposit_amount numeric(16,2) NOT NULL DEFAULT 0.00,
  balance numeric(16,2) NOT NULL DEFAULT 0.00,
  status text NOT NULL DEFAULT 'unmatched',
  reconciled_voucher_id uuid,
  reconciled_at timestamptz,
  reconciled_by uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_bank_transactions_pkey PRIMARY KEY (id),
  CONSTRAINT acc_bank_transactions_status_check CHECK (status IN ('unmatched', 'matched', 'cleared', 'disputed')),
  CONSTRAINT acc_bank_transactions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT acc_bank_transactions_bank_ledger_id_fkey FOREIGN KEY (bank_ledger_id) REFERENCES public.acc_ledgers(id) ON DELETE CASCADE,
  CONSTRAINT acc_bank_transactions_reconciled_voucher_id_fkey FOREIGN KEY (reconciled_voucher_id) REFERENCES public.acc_vouchers(id) ON DELETE SET NULL,
  CONSTRAINT acc_bank_transactions_reconciled_by_fkey FOREIGN KEY (reconciled_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_acc_bt_bank_date ON public.acc_bank_transactions (bank_ledger_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_acc_bt_status ON public.acc_bank_transactions (organization_id, status);

ALTER TABLE public.acc_bank_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_bank_transactions_policy" ON public.acc_bank_transactions;
CREATE POLICY "acc_bank_transactions_policy" ON public.acc_bank_transactions FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

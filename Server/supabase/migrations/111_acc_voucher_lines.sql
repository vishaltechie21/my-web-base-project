-- 111_acc_voucher_lines.sql
-- Accounts: table acc_voucher_lines

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_voucher_lines (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL,
  line_no integer NOT NULL DEFAULT 1,
  ledger_id uuid NOT NULL,
  dr_cr text NOT NULL,
  amount numeric(16,2) NOT NULL DEFAULT 0.00,
  amount_fx numeric(16,2) NOT NULL DEFAULT 0.00,
  item_name text,
  quantity numeric(12,3),
  rate numeric(14,2),
  unit text,
  hsn_sac_code text,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  cgst_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  sgst_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  igst_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  cost_center_id uuid,
  line_narration text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_voucher_lines_pkey PRIMARY KEY (id),
  CONSTRAINT acc_voucher_lines_voucher_seq UNIQUE (voucher_id, line_no),
  CONSTRAINT acc_voucher_lines_dr_cr_check CHECK (dr_cr IN ('DR', 'CR')),
  CONSTRAINT acc_voucher_lines_voucher_id_fkey FOREIGN KEY (voucher_id) REFERENCES public.acc_vouchers(id) ON DELETE CASCADE,
  CONSTRAINT acc_voucher_lines_ledger_id_fkey FOREIGN KEY (ledger_id) REFERENCES public.acc_ledgers(id) ON DELETE RESTRICT,
  CONSTRAINT acc_voucher_lines_cost_center_fkey FOREIGN KEY (cost_center_id) REFERENCES public.acc_cost_centers(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_acc_vl_voucher ON public.acc_voucher_lines (voucher_id);
CREATE INDEX IF NOT EXISTS idx_acc_vl_ledger ON public.acc_voucher_lines (ledger_id);
CREATE INDEX IF NOT EXISTS idx_acc_vl_cost_center ON public.acc_voucher_lines (cost_center_id)
  WHERE cost_center_id IS NOT NULL;

ALTER TABLE public.acc_voucher_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_voucher_lines_policy" ON public.acc_voucher_lines;
CREATE POLICY "acc_voucher_lines_policy" ON public.acc_voucher_lines FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

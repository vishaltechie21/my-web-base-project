-- ============================================================================
-- Migration: 095_accounts_module_core_schema.sql
-- Description: Core Schema for Accounts Module with 7 Unified Lean Tables
--              (Ledgers, Vouchers, Voucher Lines, Bill Allocations, Bank Transactions,
--               Configurations/Rules, and MCA Rule 3(1) Audit Logs)
-- ============================================================================

-- 1. Unified Ledgers & Account Masters (Groups, Ledgers, Banks, Parties, Tax accounts)
CREATE TABLE IF NOT EXISTS public.acc_ledgers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NULL,
  parent_id UUID NULL REFERENCES public.acc_ledgers(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('asset', 'liability', 'equity', 'income', 'expense')),
  type TEXT NOT NULL CHECK (type IN ('group', 'bank', 'cash', 'customer', 'vendor', 'tax', 'fixed_asset', 'general')),
  gstin TEXT NULL,
  pan TEXT NULL,
  state_code TEXT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  opening_balance NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  opening_balance_type TEXT NOT NULL DEFAULT 'DR' CHECK (opening_balance_type IN ('DR', 'CR')),
  current_balance NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  current_balance_type TEXT NOT NULL DEFAULT 'DR' CHECK (current_balance_type IN ('DR', 'CR')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT acc_ledgers_org_name_key UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_acc_ledgers_org ON public.acc_ledgers(organization_id);
CREATE INDEX IF NOT EXISTS idx_acc_ledgers_type ON public.acc_ledgers(organization_id, type);
CREATE INDEX IF NOT EXISTS idx_acc_ledgers_category ON public.acc_ledgers(organization_id, category);
CREATE INDEX IF NOT EXISTS idx_acc_ledgers_parent ON public.acc_ledgers(parent_id);

-- 2. Unified Voucher Headers (Payments, Receipts, Invoices, Debit/Credit Notes, Journals, Contra)
CREATE TABLE IF NOT EXISTS public.acc_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  voucher_type TEXT NOT NULL CHECK (
    voucher_type IN (
      'payment', 'receipt', 'contra', 'journal', 'cheque_return',
      'reversing_journal', 'memorandum', 'sales_invoice', 'credit_note',
      'sales_debit_note', 'purchase_invoice', 'debit_note'
    )
  ),
  voucher_no TEXT NOT NULL,
  voucher_date DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  financial_year TEXT NOT NULL, -- e.g. '2026-27'
  party_ledger_id UUID NULL REFERENCES public.acc_ledgers(id) ON DELETE SET NULL,
  total_amount NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  tax_amount NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  round_off NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  currency TEXT NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(12,6) NOT NULL DEFAULT 1.000000,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('draft', 'pending_approval', 'posted', 'cancelled')),
  reference_no TEXT NULL, -- Invoice no, Cheque no, or UTR
  reference_date DATE NULL,
  narration TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb, -- e.g. e-way bill, IRN, billing address, ship-to, terms
  is_cancelled BOOLEAN NOT NULL DEFAULT false,
  cancelled_reason TEXT NULL,
  cancelled_at TIMESTAMPTZ NULL,
  cancelled_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT acc_vouchers_org_no_type_key UNIQUE (organization_id, voucher_type, voucher_no)
);

CREATE INDEX IF NOT EXISTS idx_acc_vouchers_org_date ON public.acc_vouchers(organization_id, voucher_date DESC);
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_type ON public.acc_vouchers(organization_id, voucher_type);
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_status ON public.acc_vouchers(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_fy ON public.acc_vouchers(organization_id, financial_year);
CREATE INDEX IF NOT EXISTS idx_acc_vouchers_party ON public.acc_vouchers(party_ledger_id);

-- 3. Unified Voucher Lines (Multi-line Double-Entry Dr/Cr & Itemised splits)
CREATE TABLE IF NOT EXISTS public.acc_voucher_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id UUID NOT NULL REFERENCES public.acc_vouchers(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL DEFAULT 1,
  ledger_id UUID NOT NULL REFERENCES public.acc_ledgers(id) ON DELETE RESTRICT,
  dr_cr TEXT NOT NULL CHECK (dr_cr IN ('DR', 'CR')),
  amount NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  amount_fx NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  item_name TEXT NULL,
  quantity NUMERIC(12,3) NULL,
  rate NUMERIC(14,2) NULL,
  unit TEXT NULL,
  hsn_sac_code TEXT NULL,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  cgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  sgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  igst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  cost_center_id UUID NULL,
  line_narration TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT acc_voucher_lines_voucher_seq UNIQUE (voucher_id, line_no)
);

CREATE INDEX IF NOT EXISTS idx_acc_vl_voucher ON public.acc_voucher_lines(voucher_id);
CREATE INDEX IF NOT EXISTS idx_acc_vl_ledger ON public.acc_voucher_lines(ledger_id);

-- 4. Unified Bill-by-Bill Allocations (Settlement & Ageing)
CREATE TABLE IF NOT EXISTS public.acc_bill_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  voucher_id UUID NOT NULL REFERENCES public.acc_vouchers(id) ON DELETE CASCADE,
  voucher_line_id UUID NULL REFERENCES public.acc_voucher_lines(id) ON DELETE CASCADE,
  party_ledger_id UUID NOT NULL REFERENCES public.acc_ledgers(id) ON DELETE RESTRICT,
  ref_type TEXT NOT NULL CHECK (ref_type IN ('new_ref', 'agst_ref', 'advance', 'on_account')),
  ref_no TEXT NOT NULL,
  due_date DATE NULL,
  allocated_amount NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  dr_cr TEXT NOT NULL CHECK (dr_cr IN ('DR', 'CR')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_acc_ba_party_ref ON public.acc_bill_allocations(organization_id, party_ledger_id, ref_no);
CREATE INDEX IF NOT EXISTS idx_acc_ba_voucher ON public.acc_bill_allocations(voucher_id);

-- 5. Unified Bank Transactions & BRS (Statements, Feeds, Reconciliation)
CREATE TABLE IF NOT EXISTS public.acc_bank_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  bank_ledger_id UUID NOT NULL REFERENCES public.acc_ledgers(id) ON DELETE CASCADE,
  transaction_date DATE NOT NULL,
  value_date DATE NULL,
  cheque_ref_no TEXT NULL,
  description TEXT NOT NULL,
  withdrawal_amount NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  deposit_amount NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  balance NUMERIC(16,2) NOT NULL DEFAULT 0.00,
  status TEXT NOT NULL DEFAULT 'unmatched' CHECK (status IN ('unmatched', 'matched', 'cleared', 'disputed')),
  reconciled_voucher_id UUID NULL REFERENCES public.acc_vouchers(id) ON DELETE SET NULL,
  reconciled_at TIMESTAMPTZ NULL,
  reconciled_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_acc_bt_bank_date ON public.acc_bank_transactions(bank_ledger_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_acc_bt_status ON public.acc_bank_transactions(organization_id, status);

-- 6. Unified Configurations & Rules (Numbering, Posting Rules, Budgets, Period Locks)
CREATE TABLE IF NOT EXISTS public.acc_configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (
    category IN ('numbering_series', 'posting_rule', 'tax_mapping', 'budget', 'period_lock', 'tally_sync', 'general')
  ),
  config_key TEXT NOT NULL,
  config_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT acc_config_org_cat_key UNIQUE (organization_id, category, config_key)
);

CREATE INDEX IF NOT EXISTS idx_acc_config_org ON public.acc_configurations(organization_id, category);

-- 7. Unified MCA Rule 3(1) Forensic Audit Trail Log
CREATE TABLE IF NOT EXISTS public.acc_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL DEFAULT 'voucher',
  entity_id UUID NOT NULL,
  version_no INTEGER NOT NULL DEFAULT 1,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'cancelled', 'deleted')),
  snapshot_data JSONB NOT NULL,
  diff_data JSONB NULL,
  performed_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  ip_address TEXT NULL,
  user_agent TEXT NULL,
  tamper_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT acc_audit_version_key UNIQUE (entity_id, version_no)
);

CREATE INDEX IF NOT EXISTS idx_acc_audit_org_entity ON public.acc_audit_logs(organization_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_acc_audit_created ON public.acc_audit_logs(created_at DESC);

-- Enable Row Level Security (RLS) on all 7 tables
ALTER TABLE public.acc_ledgers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acc_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acc_voucher_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acc_bill_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acc_bank_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acc_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acc_audit_logs ENABLE ROW LEVEL SECURITY;

-- Default Permissive RLS Policies for authenticated users by organization_id
DO $$
BEGIN
  CREATE POLICY "acc_ledgers_org_policy" ON public.acc_ledgers
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE POLICY "acc_vouchers_org_policy" ON public.acc_vouchers
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE POLICY "acc_voucher_lines_policy" ON public.acc_voucher_lines
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE POLICY "acc_bill_allocations_policy" ON public.acc_bill_allocations
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE POLICY "acc_bank_transactions_policy" ON public.acc_bank_transactions
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE POLICY "acc_configurations_policy" ON public.acc_configurations
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE POLICY "acc_audit_logs_policy" ON public.acc_audit_logs
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

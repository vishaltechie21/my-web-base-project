-- 107_acc_ledgers.sql
-- Accounts: table acc_ledgers

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_ledgers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  code text,
  parent_id uuid,
  category text NOT NULL,
  type text NOT NULL,
  gstin text,
  pan text,
  state_code text,
  currency text NOT NULL DEFAULT 'INR',
  opening_balance numeric(16,2) NOT NULL DEFAULT 0.00,
  opening_balance_type text NOT NULL DEFAULT 'DR',
  current_balance numeric(16,2) NOT NULL DEFAULT 0.00,
  current_balance_type text NOT NULL DEFAULT 'DR',
  is_active boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_ledgers_pkey PRIMARY KEY (id),
  CONSTRAINT acc_ledgers_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT acc_ledgers_category_check CHECK (category IN ('asset', 'liability', 'equity', 'income', 'expense')),
  CONSTRAINT acc_ledgers_type_check CHECK (type IN ('group', 'bank', 'cash', 'customer', 'vendor', 'tax', 'fixed_asset', 'general')),
  CONSTRAINT acc_ledgers_opening_balance_type_check CHECK (opening_balance_type IN ('DR', 'CR')),
  CONSTRAINT acc_ledgers_current_balance_type_check CHECK (current_balance_type IN ('DR', 'CR')),
  CONSTRAINT acc_ledgers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT acc_ledgers_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.acc_ledgers(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_acc_ledgers_org ON public.acc_ledgers (organization_id);
CREATE INDEX IF NOT EXISTS idx_acc_ledgers_type ON public.acc_ledgers (organization_id, type);
CREATE INDEX IF NOT EXISTS idx_acc_ledgers_category ON public.acc_ledgers (organization_id, category);
CREATE INDEX IF NOT EXISTS idx_acc_ledgers_parent ON public.acc_ledgers (parent_id);

ALTER TABLE public.acc_ledgers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_ledgers_org_policy" ON public.acc_ledgers;
CREATE POLICY "acc_ledgers_org_policy" ON public.acc_ledgers FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

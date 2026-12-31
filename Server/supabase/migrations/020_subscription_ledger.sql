-- 020_subscription_ledger.sql
-- Core: table subscription_ledger

BEGIN;

CREATE TABLE IF NOT EXISTS public.subscription_ledger (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  transaction_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  old_state jsonb,
  new_state jsonb,
  message text,
  admin_response text,
  performed_by uuid,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_ledger_pkey PRIMARY KEY (id),
  CONSTRAINT subscription_ledger_transaction_type_check CHECK (transaction_type IN (
    'create', 'renew', 'upgrade', 'downgrade', 'addon_add', 'addon_remove', 'expire', 'grace_start',
    'freeze', 'reactivate', 'cancel'
  )),
  CONSTRAINT subscription_ledger_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  CONSTRAINT subscription_ledger_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT subscription_ledger_performed_by_fkey FOREIGN KEY (performed_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_sub_ledger_org ON public.subscription_ledger (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sub_ledger_status ON public.subscription_ledger (status, created_at DESC);

COMMIT;

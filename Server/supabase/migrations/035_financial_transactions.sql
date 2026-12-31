-- 035_financial_transactions.sql
-- CRM: table financial_transactions

BEGIN;

CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  related_person_id uuid,
  property_id uuid,
  type text NOT NULL,
  amount numeric(15,2) NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  transaction_date timestamptz DEFAULT now(),
  description text,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT financial_transactions_pkey PRIMARY KEY (id),
  CONSTRAINT financial_transactions_status_check CHECK (status IN ('completed', 'pending', 'overdue', 'failed', 'cancelled', 'paid')),
  CONSTRAINT financial_transactions_type_check CHECK (type IN ('sale', 'rent', 'request', 'payout')),
  CONSTRAINT financial_transactions_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_financial_transactions_user_id ON public.financial_transactions (user_id);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_type ON public.financial_transactions (type);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_status ON public.financial_transactions (status);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_property_id ON public.financial_transactions (property_id);

COMMIT;

-- 136_hms_supplier_payments.sql
-- Hospital: table hms_supplier_payments

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_supplier_payments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  amount numeric(12,2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'cash',
  reference_no text,
  paid_on date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_supplier_payments_pkey PRIMARY KEY (id),
  CONSTRAINT hms_supplier_payments_amount_check CHECK (amount > 0),
  CONSTRAINT hms_supplier_payments_payment_method_check CHECK (payment_method IN ('cash', 'card', 'upi', 'netbanking', 'cheque', 'other')),
  CONSTRAINT hms_supplier_payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_supplier_payments_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.hms_suppliers(id) ON DELETE RESTRICT,
  CONSTRAINT hms_supplier_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_supplier_payments_supplier ON public.hms_supplier_payments (organization_id, supplier_id, paid_on DESC);

ALTER TABLE public.hms_supplier_payments ENABLE ROW LEVEL SECURITY;

COMMIT;

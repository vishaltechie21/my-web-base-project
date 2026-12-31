-- 131_hms_payments.sql
-- Hospital: table hms_payments

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_payments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  patient_id uuid,
  receipt_no text NOT NULL,
  amount numeric(12,2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'cash',
  reference_no text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  is_refund boolean NOT NULL DEFAULT false,
  notes text,
  collected_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_payments_pkey PRIMARY KEY (id),
  CONSTRAINT hms_payments_org_receipt_key UNIQUE (organization_id, receipt_no),
  CONSTRAINT hms_payments_amount_check CHECK (amount > 0),
  CONSTRAINT hms_payments_method_check CHECK (payment_method IN ('cash', 'card', 'upi', 'netbanking', 'cheque', 'insurance', 'wallet', 'other')),
  CONSTRAINT hms_payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_payments_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.hms_invoices(id) ON DELETE CASCADE,
  CONSTRAINT hms_payments_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.hms_patients(id) ON DELETE RESTRICT,
  CONSTRAINT hms_payments_collected_by_fkey FOREIGN KEY (collected_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_payments_invoice ON public.hms_payments (invoice_id);
CREATE INDEX IF NOT EXISTS idx_hms_payments_org_paid ON public.hms_payments (organization_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_payments_patient ON public.hms_payments (patient_id, paid_at DESC);

ALTER TABLE public.hms_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_payments_org_policy" ON public.hms_payments;
CREATE POLICY "hms_payments_org_policy" ON public.hms_payments FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

-- 126_hms_invoices.sql
-- Hospital: table hms_invoices

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_invoices (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  invoice_no text NOT NULL,
  patient_id uuid,
  doctor_id uuid,
  appointment_id uuid,
  prescription_id uuid,
  lab_order_id uuid,
  encounter_type text NOT NULL DEFAULT 'opd',
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  subtotal numeric(12,2) NOT NULL DEFAULT 0.00,
  discount_percent numeric(5,2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  round_off numeric(8,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(12,2) NOT NULL DEFAULT 0.00,
  amount_paid numeric(12,2) NOT NULL DEFAULT 0.00,
  amount_due numeric(12,2) GENERATED ALWAYS AS (GREATEST(0, (COALESCE(grand_total, 0) - COALESCE(amount_paid, 0)))) STORED,
  payment_status public.hms_payment_status NOT NULL DEFAULT 'unpaid',
  notes text,
  pdf_url text,
  cancelled_at timestamptz,
  cancelled_reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  customer_name text,
  customer_mobile text,
  customer_address text,
  prescriber_name text,
  -- Made by the browser once per bill, so a retry returns the same bill.
  client_ref uuid,
  CONSTRAINT hms_invoices_pkey PRIMARY KEY (id),
  CONSTRAINT hms_invoices_org_no_key UNIQUE (organization_id, invoice_no),
  CONSTRAINT hms_invoices_encounter_check CHECK (encounter_type IN ('opd', 'ipd', 'lab', 'pharmacy', 'procedure', 'other')),
  CONSTRAINT hms_invoices_amounts_check CHECK (subtotal >= 0 AND discount_amount >= 0 AND tax_amount >= 0 AND grand_total >= 0 AND amount_paid >= 0),
  CONSTRAINT hms_invoices_discount_check CHECK (discount_percent >= 0 AND discount_percent <= 100),
  CONSTRAINT hms_invoices_billed_to_check CHECK (patient_id IS NOT NULL OR customer_name IS NOT NULL),
  CONSTRAINT hms_invoices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_invoices_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.hms_patients(id) ON DELETE RESTRICT,
  CONSTRAINT hms_invoices_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  CONSTRAINT hms_invoices_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES public.hms_appointments(id) ON DELETE SET NULL,
  CONSTRAINT hms_invoices_prescription_id_fkey FOREIGN KEY (prescription_id) REFERENCES public.hms_prescriptions(id) ON DELETE SET NULL,
  CONSTRAINT hms_invoices_lab_order_id_fkey FOREIGN KEY (lab_order_id) REFERENCES public.hms_lab_orders(id) ON DELETE SET NULL,
  CONSTRAINT hms_invoices_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_invoices_org_date ON public.hms_invoices (organization_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_hms_invoices_patient ON public.hms_invoices (patient_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_hms_invoices_appointment ON public.hms_invoices (appointment_id)
  WHERE appointment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_invoices_outstanding ON public.hms_invoices (organization_id, payment_status, invoice_date DESC)
  WHERE payment_status IN ('unpaid', 'partial');
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_invoices_client_ref ON public.hms_invoices (organization_id, client_ref)
  WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_invoices_lab_order ON public.hms_invoices (lab_order_id)
  WHERE lab_order_id IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_hms_invoices_touch_updated_at BEFORE UPDATE ON public.hms_invoices
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_invoices_org_policy" ON public.hms_invoices;
CREATE POLICY "hms_invoices_org_policy" ON public.hms_invoices FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

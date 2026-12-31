-- 125_hms_lab_orders.sql
-- Hospital: table hms_lab_orders

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_lab_orders (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  order_no text NOT NULL,
  patient_id uuid NOT NULL,
  doctor_id uuid,
  appointment_id uuid,
  prescription_id uuid,
  status public.hms_lab_order_status NOT NULL DEFAULT 'ordered',
  priority text NOT NULL DEFAULT 'routine',
  ordered_at timestamptz NOT NULL DEFAULT now(),
  sample_collected_at timestamptz,
  completed_at timestamptz,
  total_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Every result is in and the pathologist can look at it.
  results_ready_at timestamptz,
  report_version integer NOT NULL DEFAULT 0,
  -- Why an approved report was reopened; moves to the next version.
  revision_reason text,
  cancelled_reason text,
  -- What the QR code on the report opens. Unguessable, and shows no results.
  report_token uuid NOT NULL DEFAULT gen_random_uuid(),
  -- Made by the browser once per order, so a retry returns the same order.
  client_ref uuid,
  sample_status text NOT NULL DEFAULT 'pending',
  sample_rejected_at timestamptz,
  sample_rejected_by uuid,
  sample_rejection_reason text,
  CONSTRAINT hms_lab_orders_pkey PRIMARY KEY (id),
  CONSTRAINT hms_lab_orders_org_no_key UNIQUE (organization_id, order_no),
  CONSTRAINT hms_lab_orders_priority_check CHECK (priority IN ('routine', 'urgent', 'stat')),
  CONSTRAINT hms_lab_orders_total_check CHECK (total_amount >= 0),
  CONSTRAINT hms_lab_orders_sample_status_check CHECK (sample_status IN ('pending', 'collected', 'rejected')),
  CONSTRAINT hms_lab_orders_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_orders_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.hms_patients(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_orders_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  CONSTRAINT hms_lab_orders_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES public.hms_appointments(id) ON DELETE SET NULL,
  CONSTRAINT hms_lab_orders_prescription_id_fkey FOREIGN KEY (prescription_id) REFERENCES public.hms_prescriptions(id) ON DELETE SET NULL,
  CONSTRAINT hms_lab_orders_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT hms_lab_orders_sample_rejected_by_fkey FOREIGN KEY (sample_rejected_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_orders_org_ordered ON public.hms_lab_orders (organization_id, ordered_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_lab_orders_patient ON public.hms_lab_orders (patient_id, ordered_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_lab_orders_pending ON public.hms_lab_orders (organization_id, status, ordered_at)
  WHERE status IN ('ordered', 'sample_collected', 'in_progress');
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_lab_orders_token ON public.hms_lab_orders (report_token);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_lab_orders_client_ref ON public.hms_lab_orders (organization_id, client_ref)
  WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_lab_orders_prescription ON public.hms_lab_orders (prescription_id)
  WHERE prescription_id IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_hms_lab_orders_touch_updated_at BEFORE UPDATE ON public.hms_lab_orders
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_lab_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_lab_orders_org_policy" ON public.hms_lab_orders;
CREATE POLICY "hms_lab_orders_org_policy" ON public.hms_lab_orders FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

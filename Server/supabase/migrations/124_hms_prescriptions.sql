-- 124_hms_prescriptions.sql
-- Hospital: table hms_prescriptions

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_prescriptions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  prescription_no text NOT NULL,
  patient_id uuid NOT NULL,
  doctor_id uuid,
  appointment_id uuid,
  prescribed_on date NOT NULL DEFAULT CURRENT_DATE,
  diagnosis text,
  condition_name text,
  symptoms text,
  advice text,
  instructions text,
  follow_up_days integer,
  follow_up_date date,
  status public.hms_prescription_status NOT NULL DEFAULT 'active',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  lab_test_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  CONSTRAINT hms_prescriptions_pkey PRIMARY KEY (id),
  CONSTRAINT hms_prescriptions_org_no_key UNIQUE (organization_id, prescription_no),
  CONSTRAINT hms_prescriptions_follow_up_check CHECK (follow_up_days IS NULL OR follow_up_days > 0),
  CONSTRAINT hms_prescriptions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_prescriptions_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.hms_patients(id) ON DELETE CASCADE,
  CONSTRAINT hms_prescriptions_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  CONSTRAINT hms_prescriptions_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES public.hms_appointments(id) ON DELETE SET NULL,
  CONSTRAINT hms_prescriptions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_org_created ON public.hms_prescriptions (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_patient ON public.hms_prescriptions (patient_id, prescribed_on DESC);
CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_doctor ON public.hms_prescriptions (doctor_id, prescribed_on DESC);
CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_appointment ON public.hms_prescriptions (appointment_id)
  WHERE appointment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_prescriptions_follow_up ON public.hms_prescriptions (organization_id, follow_up_date)
  WHERE follow_up_date IS NOT NULL AND status = 'active';

CREATE OR REPLACE TRIGGER trg_hms_prescriptions_touch_updated_at BEFORE UPDATE ON public.hms_prescriptions
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_prescriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_prescriptions_org_policy" ON public.hms_prescriptions;
CREATE POLICY "hms_prescriptions_org_policy" ON public.hms_prescriptions FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

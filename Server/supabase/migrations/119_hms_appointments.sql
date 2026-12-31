-- 119_hms_appointments.sql
-- Hospital: table hms_appointments

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_appointments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  appointment_no text NOT NULL,
  patient_id uuid NOT NULL,
  doctor_id uuid,
  department_id uuid,
  -- department_id is a real FK here. The reference stored department as free
  -- text and later needed a resolver to display a name; this avoids that.
  scheduled_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 15,
  appointment_type text NOT NULL DEFAULT 'consultation',
  consultation_mode text NOT NULL DEFAULT 'opd',
  status public.hms_appointment_status NOT NULL DEFAULT 'scheduled',
  reason text,
  symptoms text,
  weight_kg numeric(5,2),
  blood_pressure text,
  temperature_c numeric(4,1),
  pulse_bpm integer,
  consultation_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  checked_in_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  reschedule_of uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_appointments_pkey PRIMARY KEY (id),
  CONSTRAINT hms_appointments_org_no_key UNIQUE (organization_id, appointment_no),
  CONSTRAINT hms_appointments_duration_check CHECK (duration_minutes >= 5 AND duration_minutes <= 480),
  CONSTRAINT hms_appointments_fee_check CHECK (consultation_fee >= 0),
  CONSTRAINT hms_appointments_type_check CHECK (appointment_type IN ('consultation', 'follow_up', 'emergency', 'procedure', 'teleconsult')),
  CONSTRAINT hms_appointments_mode_check CHECK (consultation_mode IN ('opd', 'online')),
  CONSTRAINT hms_appointments_vitals_check CHECK ((weight_kg IS NULL OR weight_kg > 0) AND (pulse_bpm IS NULL OR (pulse_bpm >= 20 AND pulse_bpm <= 300))),
  CONSTRAINT hms_appointments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_appointments_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.hms_patients(id) ON DELETE CASCADE,
  CONSTRAINT hms_appointments_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  CONSTRAINT hms_appointments_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.hms_departments(id) ON DELETE SET NULL,
  CONSTRAINT hms_appointments_reschedule_of_fkey FOREIGN KEY (reschedule_of) REFERENCES public.hms_appointments(id) ON DELETE SET NULL,
  CONSTRAINT hms_appointments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_appointments_no_double_book ON public.hms_appointments (doctor_id, scheduled_at)
  WHERE doctor_id IS NOT NULL AND status NOT IN ('cancelled', 'no_show');
CREATE INDEX IF NOT EXISTS idx_hms_appointments_org_scheduled ON public.hms_appointments (organization_id, scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_appointments_patient ON public.hms_appointments (patient_id, scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_appointments_doctor_day ON public.hms_appointments (doctor_id, scheduled_at)
  WHERE status NOT IN ('cancelled', 'no_show');
CREATE INDEX IF NOT EXISTS idx_hms_appointments_org_live ON public.hms_appointments (organization_id, scheduled_at)
  WHERE status IN ('scheduled', 'confirmed', 'checked_in', 'in_consultation');
CREATE INDEX IF NOT EXISTS idx_hms_appointments_org_department ON public.hms_appointments (organization_id, department_id);

CREATE OR REPLACE TRIGGER trg_hms_appointments_touch_updated_at BEFORE UPDATE ON public.hms_appointments
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_appointments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_appointments_org_policy" ON public.hms_appointments;
CREATE POLICY "hms_appointments_org_policy" ON public.hms_appointments FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

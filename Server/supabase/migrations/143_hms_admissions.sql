-- 143_hms_admissions.sql
-- Hospital: table hms_admissions

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_admissions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  admission_no text NOT NULL,
  patient_id uuid NOT NULL,
  -- Nullable so a patient can be admitted before a bed is free, which the
  -- Bahmni docs call out as a real workflow their newer module lost.
  bed_id uuid,
  admitting_doctor_id uuid,
  department_id uuid,
  admitted_at timestamptz NOT NULL DEFAULT now(),
  expected_discharge_at timestamptz,
  discharged_at timestamptz,
  status text NOT NULL DEFAULT 'admitted',
  admission_type text NOT NULL DEFAULT 'planned',
  reason text,
  diagnosis text,
  discharge_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_admissions_pkey PRIMARY KEY (id),
  CONSTRAINT hms_admissions_org_no_key UNIQUE (organization_id, admission_no),
  CONSTRAINT hms_admissions_status_check CHECK (status IN ('admitted', 'discharged', 'transferred_out', 'absconded', 'expired', 'cancelled')),
  CONSTRAINT hms_admissions_type_check CHECK (admission_type IN ('planned', 'emergency', 'referral', 'day_care', 'maternity')),
  CONSTRAINT hms_admissions_discharge_check CHECK ((status = 'admitted' AND discharged_at IS NULL) OR status <> 'admitted'),
  CONSTRAINT hms_admissions_dates_check CHECK (discharged_at IS NULL OR discharged_at >= admitted_at),
  CONSTRAINT hms_admissions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_admissions_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.hms_patients(id) ON DELETE RESTRICT,
  CONSTRAINT hms_admissions_bed_id_fkey FOREIGN KEY (bed_id) REFERENCES public.hms_beds(id) ON DELETE SET NULL,
  CONSTRAINT hms_admissions_admitting_doctor_id_fkey FOREIGN KEY (admitting_doctor_id) REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  CONSTRAINT hms_admissions_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.hms_departments(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_admissions_one_active_per_bed ON public.hms_admissions (bed_id)
  WHERE status = 'admitted' AND bed_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_admissions_one_active_per_patient ON public.hms_admissions (patient_id)
  WHERE status = 'admitted';
CREATE INDEX IF NOT EXISTS idx_hms_admissions_org_status_admitted ON public.hms_admissions (organization_id, status, admitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_admissions_org_patient ON public.hms_admissions (organization_id, patient_id, admitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_admissions_org_doctor ON public.hms_admissions (organization_id, admitting_doctor_id, admitted_at DESC)
  WHERE admitting_doctor_id IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_hms_admissions_touch_updated_at BEFORE UPDATE ON public.hms_admissions
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_admissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_admissions_org_policy" ON public.hms_admissions;
CREATE POLICY "hms_admissions_org_policy" ON public.hms_admissions FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.hms_admissions FROM anon;
GRANT ALL ON public.hms_admissions TO service_role;

COMMIT;

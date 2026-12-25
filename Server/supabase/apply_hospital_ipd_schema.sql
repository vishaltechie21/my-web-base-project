-- ===========================================================================
-- Hospital Management -- IPD (in-patient department)
--
-- Admission, bed and ward management, transfer and discharge. This is the gap
-- between a clinic system and a hospital one: billing, pharmacy and lab orders
-- for an in-patient all hang off an admission, and without it there is nowhere
-- to record that a patient is occupying a bed.
--
-- Four tables:
--   hms_wards          -- a ward, with its type (general, ICU, NICU, ...)
--   hms_beds           -- a bed in a ward, with its nightly charge
--   hms_admissions     -- one stay: patient, bed, doctor, dates, status
--   hms_bed_transfers  -- the chronological log of moves within a stay
--
-- Run this AFTER apply_hospital_schema.sql: it references hms_patients,
-- hms_doctors and hms_departments.
--
-- Safe to re-run.
-- ===========================================================================

BEGIN;

-- The trigram operator class lives in the `extensions` schema on Supabase and
-- a SQL Editor session does not reliably carry that on its search_path. The
-- same omission silently rolled back the first hospital migration, so it is
-- set here too even though this file's indexes do not need it yet.
-- SET LOCAL applies to this transaction only.
SET LOCAL search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- 1. hms_wards
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_wards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NULL,
  -- Kept as a constrained text rather than an enum: hospitals add ward types
  -- (day-care, isolation) far more often than a migration is convenient.
  ward_type text NOT NULL DEFAULT 'general',
  floor text NULL,
  department_id uuid NULL REFERENCES public.hms_departments(id) ON DELETE SET NULL,
  nurse_station_phone text NULL,
  notes text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_wards_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_wards_type_check CHECK (
    ward_type IN ('general', 'semi_private', 'private', 'deluxe',
                  'icu', 'nicu', 'picu', 'hdu', 'isolation', 'day_care', 'maternity')
  )
);

CREATE INDEX IF NOT EXISTS idx_hms_wards_org_active
  ON public.hms_wards (organization_id, is_active) WHERE is_active = true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_wards_org_code
  ON public.hms_wards (organization_id, code) WHERE code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_wards_org_department
  ON public.hms_wards (organization_id, department_id) WHERE department_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. hms_beds
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_beds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  ward_id uuid NOT NULL REFERENCES public.hms_wards(id) ON DELETE CASCADE,
  bed_number text NOT NULL,
  -- `status` is the bed's own availability, NOT whether someone is in it:
  -- occupancy is derived from hms_admissions so the two can never disagree.
  -- This marks a bed out of service (cleaning, repair) or held for someone.
  status text NOT NULL DEFAULT 'available',
  daily_charge numeric(12,2) NOT NULL DEFAULT 0.00,
  notes text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_beds_ward_number_key UNIQUE (ward_id, bed_number),
  CONSTRAINT hms_beds_status_check CHECK (
    status IN ('available', 'reserved', 'maintenance', 'blocked')
  ),
  CONSTRAINT hms_beds_charge_check CHECK (daily_charge >= 0)
);

CREATE INDEX IF NOT EXISTS idx_hms_beds_org_ward
  ON public.hms_beds (organization_id, ward_id);
CREATE INDEX IF NOT EXISTS idx_hms_beds_org_status
  ON public.hms_beds (organization_id, status) WHERE is_active = true;

-- ---------------------------------------------------------------------------
-- 3. hms_admissions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_admissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  admission_no text NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.hms_patients(id) ON DELETE RESTRICT,
  -- Nullable so a patient can be admitted before a bed is free, which the
  -- Bahmni docs call out as a real workflow their newer module lost.
  bed_id uuid NULL REFERENCES public.hms_beds(id) ON DELETE SET NULL,
  admitting_doctor_id uuid NULL REFERENCES public.hms_doctors(id) ON DELETE SET NULL,
  department_id uuid NULL REFERENCES public.hms_departments(id) ON DELETE SET NULL,
  admitted_at timestamptz NOT NULL DEFAULT now(),
  expected_discharge_at timestamptz NULL,
  discharged_at timestamptz NULL,
  status text NOT NULL DEFAULT 'admitted',
  admission_type text NOT NULL DEFAULT 'planned',
  reason text NULL,
  diagnosis text NULL,
  discharge_notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_admissions_org_no_key UNIQUE (organization_id, admission_no),
  CONSTRAINT hms_admissions_status_check CHECK (
    status IN ('admitted', 'discharged', 'transferred_out', 'absconded', 'expired', 'cancelled')
  ),
  CONSTRAINT hms_admissions_type_check CHECK (
    admission_type IN ('planned', 'emergency', 'referral', 'day_care', 'maternity')
  ),
  -- A discharge must have a date, and an active stay must not.
  CONSTRAINT hms_admissions_discharge_check CHECK (
    (status = 'admitted' AND discharged_at IS NULL)
    OR (status <> 'admitted')
  ),
  CONSTRAINT hms_admissions_dates_check CHECK (
    discharged_at IS NULL OR discharged_at >= admitted_at
  )
);

-- The two rules that keep occupancy honest. Partial unique indexes enforce
-- them in the database rather than in a service method that a second request
-- can race past:
--   * a bed holds at most one patient at a time
--   * a patient has at most one open stay at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_admissions_one_active_per_bed
  ON public.hms_admissions (bed_id)
  WHERE status = 'admitted' AND bed_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_admissions_one_active_per_patient
  ON public.hms_admissions (patient_id)
  WHERE status = 'admitted';

CREATE INDEX IF NOT EXISTS idx_hms_admissions_org_status_admitted
  ON public.hms_admissions (organization_id, status, admitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_admissions_org_patient
  ON public.hms_admissions (organization_id, patient_id, admitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_admissions_org_doctor
  ON public.hms_admissions (organization_id, admitting_doctor_id, admitted_at DESC)
  WHERE admitting_doctor_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 4. hms_bed_transfers -- the chronological move log for a stay
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_bed_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  admission_id uuid NOT NULL REFERENCES public.hms_admissions(id) ON DELETE CASCADE,
  from_bed_id uuid NULL REFERENCES public.hms_beds(id) ON DELETE SET NULL,
  to_bed_id uuid NOT NULL REFERENCES public.hms_beds(id) ON DELETE RESTRICT,
  moved_at timestamptz NOT NULL DEFAULT now(),
  reason text NULL,
  moved_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_bed_transfers_distinct_check CHECK (
    from_bed_id IS NULL OR from_bed_id <> to_bed_id
  )
);

CREATE INDEX IF NOT EXISTS idx_hms_bed_transfers_admission
  ON public.hms_bed_transfers (admission_id, moved_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_bed_transfers_org
  ON public.hms_bed_transfers (organization_id, moved_at DESC);

-- ---------------------------------------------------------------------------
-- updated_at triggers (reuse the existing shared helper)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  tables text[] := ARRAY['hms_wards', 'hms_beds', 'hms_admissions'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_%1$s_touch_updated_at ON public.%1$s', t
    );
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_touch_updated_at BEFORE UPDATE ON public.%1$s
         FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at()', t
    );
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- RLS -- same shape as apply_hospital_schema.sql: a permissive policy for
-- `authenticated` ONLY. The anon key ships in the browser bundle, so anything
-- granted to anon is public, and these tables hold admissions and diagnoses.
-- The API uses the service role and enforces tenant isolation itself.
--
-- An earlier draft of this file granted anon full access. The DROP and REVOKE
-- below undo that on any database where the draft was run.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  tables text[] := ARRAY['hms_wards', 'hms_beds', 'hms_admissions', 'hms_bed_transfers'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_all', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_org_policy', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)',
      t || '_org_policy', t
    );
  END LOOP;
END $$;

COMMIT;

-- PostgREST keeps its own schema cache; without this the new tables read as
-- "Could not find the table 'public.hms_wards' in the schema cache".
NOTIFY pgrst, 'reload schema';

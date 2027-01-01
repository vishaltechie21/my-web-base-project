-- 116_hms_patients.sql
-- Hospital: table hms_patients

BEGIN;

SET LOCAL search_path = public, extensions;

CREATE TABLE IF NOT EXISTS public.hms_patients (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  uhid text NOT NULL,
  user_id uuid,
  full_name text NOT NULL,
  date_of_birth date,
  age_years integer,
  gender public.hms_gender NOT NULL DEFAULT 'unknown',
  blood_group text,
  mobile text NOT NULL,
  alternate_mobile text,
  whatsapp_number text,
  email text,
  address_line text,
  city text,
  district text,
  state text,
  country text DEFAULT 'India',
  postal_code text,
  marital_status text,
  occupation text,
  height_cm numeric(5,1),
  weight_kg numeric(5,2),
  allergies text,
  chronic_conditions text,
  current_medications text,
  previous_surgeries text,
  family_medical_history text,
  insurance_provider text,
  insurance_policy_number text,
  referred_by text,
  registered_by uuid,
  profile_image_url text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_patients_pkey PRIMARY KEY (id),
  CONSTRAINT hms_patients_org_uhid_key UNIQUE (organization_id, uhid),
  CONSTRAINT hms_patients_age_check CHECK (age_years IS NULL OR (age_years >= 0 AND age_years <= 130)),
  CONSTRAINT hms_patients_dob_check CHECK (date_of_birth IS NULL OR date_of_birth <= CURRENT_DATE),
  CONSTRAINT hms_patients_identity_check CHECK (date_of_birth IS NOT NULL OR age_years IS NOT NULL),
  CONSTRAINT hms_patients_vitals_check CHECK ((height_cm IS NULL OR height_cm > 0) AND (weight_kg IS NULL OR weight_kg > 0)),
  CONSTRAINT hms_patients_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_patients_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT hms_patients_registered_by_fkey FOREIGN KEY (registered_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_patients_org_created ON public.hms_patients (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_patients_org_mobile ON public.hms_patients (organization_id, mobile);
CREATE INDEX IF NOT EXISTS idx_hms_patients_user ON public.hms_patients (user_id)
  WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_patients_org_active ON public.hms_patients (organization_id, is_active)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hms_patients_name_trgm ON public.hms_patients USING gin (full_name gin_trgm_ops);

CREATE OR REPLACE TRIGGER trg_hms_patients_touch_updated_at BEFORE UPDATE ON public.hms_patients
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_patients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_patients_org_policy" ON public.hms_patients;
CREATE POLICY "hms_patients_org_policy" ON public.hms_patients FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMENT ON TABLE public.hms_patients IS 'Hospital patients. Separate from public.users: patients are not system logins. Optional user_id links a patient to a portal account.';

COMMIT;

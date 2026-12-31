-- 118_hms_doctors.sql
-- Hospital: table hms_doctors

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_doctors (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  department_id uuid,
  registration_no text,
  specialization text,
  qualifications jsonb NOT NULL DEFAULT '[]'::jsonb,
  experience_years integer,
  consultation_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  follow_up_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  follow_up_window_days integer NOT NULL DEFAULT 0,
  default_slot_minutes integer NOT NULL DEFAULT 15,
  languages text[] NOT NULL DEFAULT '{}'::text[],
  bio text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_doctors_pkey PRIMARY KEY (id),
  CONSTRAINT hms_doctors_user_key UNIQUE (user_id),
  CONSTRAINT hms_doctors_experience_check CHECK (experience_years IS NULL OR (experience_years >= 0 AND experience_years <= 80)),
  CONSTRAINT hms_doctors_slot_check CHECK (default_slot_minutes >= 5 AND default_slot_minutes <= 240),
  CONSTRAINT hms_doctors_fee_check CHECK (consultation_fee >= 0 AND follow_up_fee >= 0),
  CONSTRAINT hms_doctors_follow_up_window_check CHECK (follow_up_window_days >= 0),
  CONSTRAINT hms_doctors_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_doctors_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_doctors_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.hms_departments(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_doctors_org_active ON public.hms_doctors (organization_id, is_active)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hms_doctors_org_department ON public.hms_doctors (organization_id, department_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_doctors_org_registration ON public.hms_doctors (organization_id, registration_no)
  WHERE registration_no IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_hms_doctors_touch_updated_at BEFORE UPDATE ON public.hms_doctors
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_doctors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_doctors_org_policy" ON public.hms_doctors;
CREATE POLICY "hms_doctors_org_policy" ON public.hms_doctors FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMENT ON TABLE public.hms_doctors IS 'Clinical profile extending a public.users row. Identity and login stay on users.';

COMMIT;

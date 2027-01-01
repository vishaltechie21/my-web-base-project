-- 130_hms_patient_contacts.sql
-- Hospital: table hms_patient_contacts

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_patient_contacts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  name text NOT NULL,
  phone text NOT NULL,
  relation text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  address text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_patient_contacts_pkey PRIMARY KEY (id),
  CONSTRAINT hms_patient_contacts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_patient_contacts_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.hms_patients(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_hms_patient_contacts_patient ON public.hms_patient_contacts (patient_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_patient_contacts_primary ON public.hms_patient_contacts (patient_id)
  WHERE is_primary = true;

CREATE OR REPLACE TRIGGER trg_hms_patient_contacts_touch_updated_at BEFORE UPDATE ON public.hms_patient_contacts
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_patient_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_patient_contacts_org_policy" ON public.hms_patient_contacts;
CREATE POLICY "hms_patient_contacts_org_policy" ON public.hms_patient_contacts FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

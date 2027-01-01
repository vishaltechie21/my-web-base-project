-- 142_hms_beds.sql
-- Hospital: table hms_beds

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_beds (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  ward_id uuid NOT NULL,
  bed_number text NOT NULL,
  -- `status` is the bed's own availability, NOT whether someone is in it:
  -- occupancy is derived from hms_admissions so the two can never disagree.
  -- This marks a bed out of service (cleaning, repair) or held for someone.
  status text NOT NULL DEFAULT 'available',
  daily_charge numeric(12,2) NOT NULL DEFAULT 0.00,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_beds_pkey PRIMARY KEY (id),
  CONSTRAINT hms_beds_ward_number_key UNIQUE (ward_id, bed_number),
  CONSTRAINT hms_beds_status_check CHECK (status IN ('available', 'reserved', 'maintenance', 'blocked')),
  CONSTRAINT hms_beds_charge_check CHECK (daily_charge >= 0),
  CONSTRAINT hms_beds_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_beds_ward_id_fkey FOREIGN KEY (ward_id) REFERENCES public.hms_wards(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_hms_beds_org_ward ON public.hms_beds (organization_id, ward_id);
CREATE INDEX IF NOT EXISTS idx_hms_beds_org_status ON public.hms_beds (organization_id, status)
  WHERE is_active = true;

CREATE OR REPLACE TRIGGER trg_hms_beds_touch_updated_at BEFORE UPDATE ON public.hms_beds
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_beds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_beds_org_policy" ON public.hms_beds;
CREATE POLICY "hms_beds_org_policy" ON public.hms_beds FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.hms_beds FROM anon;
GRANT ALL ON public.hms_beds TO service_role;

COMMIT;

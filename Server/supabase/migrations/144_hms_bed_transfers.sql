-- 144_hms_bed_transfers.sql
-- Hospital: table hms_bed_transfers

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_bed_transfers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  admission_id uuid NOT NULL,
  from_bed_id uuid,
  to_bed_id uuid NOT NULL,
  moved_at timestamptz NOT NULL DEFAULT now(),
  reason text,
  moved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_bed_transfers_pkey PRIMARY KEY (id),
  CONSTRAINT hms_bed_transfers_distinct_check CHECK (from_bed_id IS NULL OR from_bed_id <> to_bed_id),
  CONSTRAINT hms_bed_transfers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_bed_transfers_admission_id_fkey FOREIGN KEY (admission_id) REFERENCES public.hms_admissions(id) ON DELETE CASCADE,
  CONSTRAINT hms_bed_transfers_from_bed_id_fkey FOREIGN KEY (from_bed_id) REFERENCES public.hms_beds(id) ON DELETE SET NULL,
  CONSTRAINT hms_bed_transfers_to_bed_id_fkey FOREIGN KEY (to_bed_id) REFERENCES public.hms_beds(id) ON DELETE RESTRICT,
  CONSTRAINT hms_bed_transfers_moved_by_fkey FOREIGN KEY (moved_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_bed_transfers_admission ON public.hms_bed_transfers (admission_id, moved_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_bed_transfers_org ON public.hms_bed_transfers (organization_id, moved_at DESC);

ALTER TABLE public.hms_bed_transfers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_bed_transfers_org_policy" ON public.hms_bed_transfers;
CREATE POLICY "hms_bed_transfers_org_policy" ON public.hms_bed_transfers FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.hms_bed_transfers FROM anon;
GRANT ALL ON public.hms_bed_transfers TO service_role;

COMMIT;

-- 132_hms_prescription_items.sql
-- Hospital: table hms_prescription_items

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_prescription_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  prescription_id uuid NOT NULL,
  line_no integer NOT NULL DEFAULT 1,
  inventory_item_id uuid,
  drug_name text NOT NULL,
  strength text,
  form text,
  dosage text,
  frequency text,
  route text,
  duration_days integer,
  quantity numeric(10,2),
  instructions text,
  is_dispensed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_prescription_items_pkey PRIMARY KEY (id),
  CONSTRAINT hms_prescription_items_seq_key UNIQUE (prescription_id, line_no),
  CONSTRAINT hms_prescription_items_duration_check CHECK (duration_days IS NULL OR duration_days > 0),
  CONSTRAINT hms_prescription_items_qty_check CHECK (quantity IS NULL OR quantity > 0),
  CONSTRAINT hms_prescription_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_prescription_items_prescription_id_fkey FOREIGN KEY (prescription_id) REFERENCES public.hms_prescriptions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_hms_prescription_items_prescription ON public.hms_prescription_items (prescription_id);
CREATE INDEX IF NOT EXISTS idx_hms_prescription_items_pending ON public.hms_prescription_items (organization_id, is_dispensed)
  WHERE is_dispensed = false;

ALTER TABLE public.hms_prescription_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_prescription_items_org_policy" ON public.hms_prescription_items;
CREATE POLICY "hms_prescription_items_org_policy" ON public.hms_prescription_items FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

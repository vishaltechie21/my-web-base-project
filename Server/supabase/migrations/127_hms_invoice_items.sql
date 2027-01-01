-- 127_hms_invoice_items.sql
-- Hospital: table hms_invoice_items

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_invoice_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  line_no integer NOT NULL DEFAULT 1,
  item_type text NOT NULL DEFAULT 'service',
  source_id uuid,
  description text NOT NULL,
  quantity numeric(12,2) NOT NULL DEFAULT 1,
  unit_price numeric(12,4) NOT NULL DEFAULT 0.00,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  line_total numeric(12,2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_invoice_items_pkey PRIMARY KEY (id),
  CONSTRAINT hms_invoice_items_seq_key UNIQUE (invoice_id, line_no),
  CONSTRAINT hms_invoice_items_type_check CHECK (item_type IN ('consultation', 'procedure', 'lab_test', 'medicine', 'room', 'service', 'other')),
  CONSTRAINT hms_invoice_items_amounts_check CHECK (quantity > 0 AND unit_price >= 0 AND discount_amount >= 0 AND tax_amount >= 0 AND line_total >= 0),
  CONSTRAINT hms_invoice_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_invoice_items_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.hms_invoices(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_hms_invoice_items_invoice ON public.hms_invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_hms_invoice_items_source ON public.hms_invoice_items (item_type, source_id)
  WHERE source_id IS NOT NULL;

ALTER TABLE public.hms_invoice_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_invoice_items_org_policy" ON public.hms_invoice_items;
CREATE POLICY "hms_invoice_items_org_policy" ON public.hms_invoice_items FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

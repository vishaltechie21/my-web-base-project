-- 135_hms_purchase_items.sql
-- Hospital: table hms_purchase_items

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_purchase_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  purchase_id uuid NOT NULL,
  line_no integer NOT NULL,
  item_id uuid NOT NULL,
  batch_id uuid,
  -- Quantities and prices are per dispensing unit, as in the stock ledger.
  quantity numeric(12,2) NOT NULL,
  free_quantity numeric(12,2) NOT NULL DEFAULT 0,
  rate numeric(12,4) NOT NULL DEFAULT 0,
  mrp numeric(12,4) NOT NULL DEFAULT 0,
  discount_percent numeric(5,2) NOT NULL DEFAULT 0,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0,
  taxable_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  CONSTRAINT hms_purchase_items_pkey PRIMARY KEY (id),
  CONSTRAINT hms_purchase_items_seq_key UNIQUE (purchase_id, line_no),
  CONSTRAINT hms_purchase_items_quantity_check CHECK (quantity > 0),
  CONSTRAINT hms_purchase_items_free_quantity_check CHECK (free_quantity >= 0),
  CONSTRAINT hms_purchase_items_rate_check CHECK (rate >= 0),
  CONSTRAINT hms_purchase_items_mrp_check CHECK (mrp >= 0),
  CONSTRAINT hms_purchase_items_discount_percent_check CHECK (discount_percent >= 0 AND discount_percent <= 100),
  CONSTRAINT hms_purchase_items_gst_rate_check CHECK (gst_rate >= 0 AND gst_rate <= 100),
  CONSTRAINT hms_purchase_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_purchase_items_purchase_id_fkey FOREIGN KEY (purchase_id) REFERENCES public.hms_purchases(id) ON DELETE CASCADE,
  CONSTRAINT hms_purchase_items_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.hms_inventory_items(id) ON DELETE CASCADE,
  CONSTRAINT hms_purchase_items_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.hms_inventory_batches(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_purchase_items_batch ON public.hms_purchase_items (batch_id);

ALTER TABLE public.hms_purchase_items ENABLE ROW LEVEL SECURITY;

COMMIT;

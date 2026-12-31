-- 121_hms_inventory_items.sql
-- Hospital: table hms_inventory_items

BEGIN;

SET LOCAL search_path = public, extensions;

CREATE TABLE IF NOT EXISTS public.hms_inventory_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  sku text,
  category text NOT NULL DEFAULT 'medicine',
  composition text,
  manufacturer text,
  unit text NOT NULL DEFAULT 'unit',
  units_per_strip integer,
  strips_per_box integer,
  reorder_level numeric(12,2) NOT NULL DEFAULT 0,
  hsn_code text,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  is_prescription_required boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  total_quantity numeric(14,2) NOT NULL DEFAULT 0,
  batch_count integer NOT NULL DEFAULT 0,
  nearest_expiry date,
  is_low_stock boolean GENERATED ALWAYS AS (reorder_level > 0 AND total_quantity <= reorder_level) STORED,
  -- How far below the reorder level the item has fallen. Ordering by this is
  -- what the purchasing screen actually wants ("worst first"), and as a stored
  -- column it can be an ORDER BY the database serves from an index, instead of
  -- a sort that only works within one page.
  stock_deficit numeric(14,2) GENERATED ALWAYS AS (GREATEST(0, (reorder_level - total_quantity))) STORED,
  barcode text,
  rack_location text,
  schedule_type text NOT NULL DEFAULT 'none',
  CONSTRAINT hms_inventory_items_pkey PRIMARY KEY (id),
  CONSTRAINT hms_inventory_items_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_inventory_items_category_check CHECK (category IN ('medicine', 'equipment', 'supplies', 'consumables', 'other')),
  CONSTRAINT hms_inventory_items_packing_check CHECK ((units_per_strip IS NULL OR units_per_strip > 0) AND (strips_per_box IS NULL OR strips_per_box > 0)),
  CONSTRAINT hms_inventory_items_reorder_check CHECK (reorder_level >= 0),
  CONSTRAINT hms_inventory_items_schedule_check CHECK (schedule_type IN ('none', 'H', 'H1', 'X')),
  CONSTRAINT hms_inventory_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_org_active ON public.hms_inventory_items (organization_id, is_active)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_org_category ON public.hms_inventory_items (organization_id, category);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_inventory_items_org_sku ON public.hms_inventory_items (organization_id, sku)
  WHERE sku IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_name_trgm ON public.hms_inventory_items USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_low_stock ON public.hms_inventory_items (organization_id, stock_deficit DESC, name)
  WHERE is_active = true AND is_low_stock;
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_reorder ON public.hms_inventory_items (organization_id, total_quantity)
  WHERE is_active = true AND reorder_level > 0;
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_nearest_expiry ON public.hms_inventory_items (organization_id, nearest_expiry)
  WHERE is_active = true AND nearest_expiry IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_org_name ON public.hms_inventory_items (organization_id, name)
  WHERE is_active = true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_inventory_items_barcode ON public.hms_inventory_items (organization_id, barcode)
  WHERE barcode IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_hms_inventory_items_touch_updated_at BEFORE UPDATE ON public.hms_inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.hms_inventory_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_inventory_items_org_policy" ON public.hms_inventory_items;
CREATE POLICY "hms_inventory_items_org_policy" ON public.hms_inventory_items FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMENT ON COLUMN public.hms_inventory_items.total_quantity IS 'Derived: sum of quantity_on_hand across open batches. Maintained by trigger, never written by the app.';
COMMENT ON COLUMN public.hms_inventory_items.batch_count IS 'Derived: number of batches with stock remaining. Maintained by trigger.';
COMMENT ON COLUMN public.hms_inventory_items.nearest_expiry IS 'Derived: earliest expiry_date among batches with stock remaining. Maintained by trigger.';
COMMENT ON COLUMN public.hms_inventory_items.is_low_stock IS 'Derived: true when the item has a reorder policy and has fallen to or below it. Generated column -- never written.';
COMMENT ON COLUMN public.hms_inventory_items.stock_deficit IS 'Derived: how far below reorder_level the item is, floored at 0. Generated column -- never written.';

COMMIT;

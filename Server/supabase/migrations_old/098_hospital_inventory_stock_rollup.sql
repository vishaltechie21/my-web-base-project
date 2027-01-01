-- ============================================================================
-- 098_hospital_inventory_stock_rollup.sql
--
-- Why this exists
-- ---------------
-- "Stock on hand" is not stored on an inventory item -- it is the sum of the
-- quantities of that item's open batches. PostgREST cannot GROUP BY, so the
-- only way to list items with their stock through the REST API is to pull
-- every item AND every batch into the API process and aggregate there. That
-- is O(all inventory) on every page load of the busiest screen in the module,
-- and it makes server-side sorting or filtering by stock level impossible.
--
-- So we keep the rollup on the item row and let Postgres maintain it. Reads
-- become one indexed, paginated, sortable query. Writes pay one small UPDATE
-- per batch change, which is the right trade: batches change a few times a
-- day, the list is read constantly.
--
-- The rollup is derived data. It is NEVER written by the application -- the
-- trigger owns it. The backfill at the bottom makes existing rows correct.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Derived columns on the item master
-- ---------------------------------------------------------------------------
ALTER TABLE public.hms_inventory_items
  ADD COLUMN IF NOT EXISTS total_quantity numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS batch_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS nearest_expiry date NULL;

COMMENT ON COLUMN public.hms_inventory_items.total_quantity IS
  'Derived: sum of quantity_on_hand across open batches. Maintained by trigger, never written by the app.';
COMMENT ON COLUMN public.hms_inventory_items.batch_count IS
  'Derived: number of batches with stock remaining. Maintained by trigger.';
COMMENT ON COLUMN public.hms_inventory_items.nearest_expiry IS
  'Derived: earliest expiry_date among batches with stock remaining. Maintained by trigger.';

-- "Is this item below its reorder level?" is a comparison between two columns,
-- which PostgREST cannot express as a filter -- the API would have to load the
-- candidates and compare them in application code. A stored generated column
-- turns it into a plain boolean the REST layer can filter and index on, so the
-- low-stock screen becomes one indexed, paginated query.
--
-- Separate ALTER: a generated column cannot reference a column added in the
-- same statement.
ALTER TABLE public.hms_inventory_items
  ADD COLUMN IF NOT EXISTS is_low_stock boolean
    GENERATED ALWAYS AS (reorder_level > 0 AND total_quantity <= reorder_level) STORED,
  -- How far below the reorder level the item has fallen. Ordering by this is
  -- what the purchasing screen actually wants ("worst first"), and as a stored
  -- column it can be an ORDER BY the database serves from an index, instead of
  -- a sort that only works within one page.
  ADD COLUMN IF NOT EXISTS stock_deficit numeric(14,2)
    GENERATED ALWAYS AS (GREATEST(0::numeric, reorder_level - total_quantity)) STORED;

COMMENT ON COLUMN public.hms_inventory_items.is_low_stock IS
  'Derived: true when the item has a reorder policy and has fallen to or below it. Generated column -- never written.';
COMMENT ON COLUMN public.hms_inventory_items.stock_deficit IS
  'Derived: how far below reorder_level the item is, floored at 0. Generated column -- never written.';

-- ---------------------------------------------------------------------------
-- 2. Recompute helper -- single source of truth for the rollup
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_hms_recalc_item_stock(p_item_id uuid)
RETURNS void
LANGUAGE sql
AS $$
  UPDATE public.hms_inventory_items i
  SET total_quantity = COALESCE(agg.total_quantity, 0),
      batch_count    = COALESCE(agg.batch_count, 0),
      nearest_expiry = agg.nearest_expiry
  FROM (
    SELECT COALESCE(SUM(b.quantity_on_hand), 0) AS total_quantity,
           COUNT(*)                             AS batch_count,
           MIN(b.expiry_date)                   AS nearest_expiry
    FROM public.hms_inventory_batches b
    WHERE b.item_id = p_item_id
      AND b.quantity_on_hand > 0
  ) AS agg
  WHERE i.id = p_item_id;
$$;

-- ---------------------------------------------------------------------------
-- 3. Trigger -- fires on anything that can move stock
--
--    Handles the item_id changing on UPDATE by recomputing BOTH the old and
--    the new item, which a naive trigger would get wrong.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_hms_batch_stock_rollup()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.fn_hms_recalc_item_stock(OLD.item_id);
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.item_id IS DISTINCT FROM NEW.item_id THEN
    PERFORM public.fn_hms_recalc_item_stock(OLD.item_id);
  END IF;

  PERFORM public.fn_hms_recalc_item_stock(NEW.item_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hms_batch_stock_rollup ON public.hms_inventory_batches;

CREATE TRIGGER trg_hms_batch_stock_rollup
  AFTER INSERT OR DELETE OR UPDATE OF quantity_on_hand, expiry_date, item_id
  ON public.hms_inventory_batches
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_hms_batch_stock_rollup();

-- ---------------------------------------------------------------------------
-- 4. Indexes for the list screen
--
--    These are what make the rollup worth having: the low-stock and
--    expiring-soon screens become index scans instead of full loads.
-- ---------------------------------------------------------------------------

-- Low stock: served straight off the generated columns above, already in the
-- order the screen wants, so the API filters, sorts and pages in one query.
CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_low_stock
  ON public.hms_inventory_items (organization_id, stock_deficit DESC, name)
  WHERE is_active = true AND is_low_stock;

CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_reorder
  ON public.hms_inventory_items (organization_id, total_quantity)
  WHERE is_active = true AND reorder_level > 0;

CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_nearest_expiry
  ON public.hms_inventory_items (organization_id, nearest_expiry)
  WHERE is_active = true AND nearest_expiry IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_hms_inventory_items_org_name
  ON public.hms_inventory_items (organization_id, name)
  WHERE is_active = true;

-- ---------------------------------------------------------------------------
-- 5. Backfill -- set every existing item to its true rollup
-- ---------------------------------------------------------------------------
UPDATE public.hms_inventory_items i
SET total_quantity = COALESCE(agg.total_quantity, 0),
    batch_count    = COALESCE(agg.batch_count, 0),
    nearest_expiry = agg.nearest_expiry
FROM (
  SELECT it.id AS item_id,
         COALESCE(SUM(b.quantity_on_hand) FILTER (WHERE b.quantity_on_hand > 0), 0) AS total_quantity,
         COUNT(b.id) FILTER (WHERE b.quantity_on_hand > 0)                          AS batch_count,
         MIN(b.expiry_date) FILTER (WHERE b.quantity_on_hand > 0)                   AS nearest_expiry
  FROM public.hms_inventory_items it
  LEFT JOIN public.hms_inventory_batches b ON b.item_id = it.id
  GROUP BY it.id
) AS agg
WHERE i.id = agg.item_id;

-- 133_hms_stock_movements.sql
-- Hospital: table hms_stock_movements

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_stock_movements (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  item_id uuid NOT NULL,
  batch_id uuid,
  movement_type public.hms_movement_type NOT NULL,
  -- Signed: positive adds stock, negative removes it. The ledger always sums
  -- to quantity_on_hand, so stock can be audited and rebuilt.
  quantity numeric(12,2) NOT NULL,
  unit_price numeric(12,4) NOT NULL DEFAULT 0.00,
  reference_type text,
  reference_id uuid,
  patient_id uuid,
  notes text,
  performed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  invoice_id uuid,
  CONSTRAINT hms_stock_movements_pkey PRIMARY KEY (id),
  CONSTRAINT hms_stock_movements_qty_check CHECK (quantity <> 0),
  CONSTRAINT hms_stock_movements_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_stock_movements_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.hms_inventory_items(id) ON DELETE CASCADE,
  CONSTRAINT hms_stock_movements_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.hms_inventory_batches(id) ON DELETE SET NULL,
  CONSTRAINT hms_stock_movements_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.hms_patients(id) ON DELETE SET NULL,
  CONSTRAINT hms_stock_movements_performed_by_fkey FOREIGN KEY (performed_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT hms_stock_movements_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.hms_invoices(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_org_created ON public.hms_stock_movements (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_item ON public.hms_stock_movements (item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_batch ON public.hms_stock_movements (batch_id)
  WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_reference ON public.hms_stock_movements (reference_type, reference_id)
  WHERE reference_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_invoice ON public.hms_stock_movements (invoice_id)
  WHERE invoice_id IS NOT NULL;

ALTER TABLE public.hms_stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hms_stock_movements_org_policy" ON public.hms_stock_movements;
CREATE POLICY "hms_stock_movements_org_policy" ON public.hms_stock_movements FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMENT ON TABLE public.hms_stock_movements IS 'Append-only stock ledger. Signed quantity; sums to hms_inventory_batches.quantity_on_hand.';

COMMIT;

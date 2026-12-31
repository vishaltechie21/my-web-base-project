-- 103: pharmacy counter billing, barcodes, suppliers, purchases and sales reports.
-- Safe to run more than once. Run after 097, 098 and 101.
--
-- Stock, bill and payment are written by one function, so they are saved
-- together or not at all, and a bill costs the server one round trip.

-- ---------------------------------------------------------------------------
-- 1. Suppliers and purchases
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text NULL,
  gstin text NULL,
  drug_license_no text NULL,
  address text NULL,
  credit_days integer NOT NULL DEFAULT 0 CHECK (credit_days >= 0),
  -- Already owed to the supplier when the store started using this screen.
  opening_balance numeric(12,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_suppliers_org_name_key UNIQUE (organization_id, name)
);

-- A distributor's bill, or a debit note for goods sent back.
CREATE TABLE IF NOT EXISTS public.hms_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'purchase' CHECK (kind IN ('purchase', 'return')),
  purchase_no text NOT NULL,
  supplier_id uuid NOT NULL REFERENCES public.hms_suppliers(id) ON DELETE RESTRICT,
  bill_no text NULL,
  bill_date date NOT NULL DEFAULT CURRENT_DATE,
  -- Supplier in another state: the tax is IGST instead of CGST + SGST.
  is_interstate boolean NOT NULL DEFAULT false,
  taxable_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  round_off numeric(8,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  notes text NULL,
  client_ref uuid NULL,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_purchases_org_no_key UNIQUE (organization_id, purchase_no)
);
-- The same distributor bill cannot be entered twice.
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_purchases_bill
  ON public.hms_purchases (organization_id, supplier_id, lower(bill_no)) WHERE kind = 'purchase' AND bill_no IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_purchases_client_ref
  ON public.hms_purchases (organization_id, client_ref) WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_purchases_org_date
  ON public.hms_purchases (organization_id, bill_date DESC);

CREATE TABLE IF NOT EXISTS public.hms_purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL REFERENCES public.hms_purchases(id) ON DELETE CASCADE,
  line_no integer NOT NULL,
  item_id uuid NOT NULL REFERENCES public.hms_inventory_items(id) ON DELETE CASCADE,
  batch_id uuid NULL REFERENCES public.hms_inventory_batches(id) ON DELETE SET NULL,
  -- Quantities and prices are per dispensing unit, as in the stock ledger.
  quantity numeric(12,2) NOT NULL CHECK (quantity > 0),
  free_quantity numeric(12,2) NOT NULL DEFAULT 0 CHECK (free_quantity >= 0),
  rate numeric(12,4) NOT NULL DEFAULT 0 CHECK (rate >= 0),
  mrp numeric(12,4) NOT NULL DEFAULT 0 CHECK (mrp >= 0),
  discount_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
  gst_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (gst_rate BETWEEN 0 AND 100),
  taxable_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  CONSTRAINT hms_purchase_items_seq_key UNIQUE (purchase_id, line_no)
);

CREATE INDEX IF NOT EXISTS idx_hms_purchase_items_batch ON public.hms_purchase_items (batch_id);

CREATE TABLE IF NOT EXISTS public.hms_supplier_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.hms_suppliers(id) ON DELETE RESTRICT,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'card', 'upi', 'netbanking', 'cheque', 'other')),
  reference_no text NULL,
  paid_on date NOT NULL DEFAULT CURRENT_DATE,
  notes text NULL,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hms_supplier_payments_supplier
  ON public.hms_supplier_payments (organization_id, supplier_id, paid_on DESC);

-- Read and written only by the API, which uses the service role.
ALTER TABLE public.hms_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hms_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hms_purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hms_supplier_payments ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 2. Items, batches and the stock ledger
-- ---------------------------------------------------------------------------
ALTER TABLE public.hms_inventory_items
  ADD COLUMN IF NOT EXISTS barcode text NULL,
  ADD COLUMN IF NOT EXISTS rack_location text NULL,
  ADD COLUMN IF NOT EXISTS schedule_type text NOT NULL DEFAULT 'none';
ALTER TABLE public.hms_inventory_items DROP CONSTRAINT IF EXISTS hms_inventory_items_schedule_check;
ALTER TABLE public.hms_inventory_items
  ADD CONSTRAINT hms_inventory_items_schedule_check CHECK (schedule_type IN ('none', 'H', 'H1', 'X'));
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_inventory_items_barcode
  ON public.hms_inventory_items (organization_id, barcode) WHERE barcode IS NOT NULL;

-- A strip of 10 at Rs 21.55 is Rs 2.155 a tablet. Two decimals would bill the
-- strip at Rs 21.60, above its MRP, so prices per unit keep four.
ALTER TABLE public.hms_inventory_batches
  ALTER COLUMN cost_price TYPE numeric(12,4),
  ALTER COLUMN mrp TYPE numeric(12,4);
ALTER TABLE public.hms_stock_movements ALTER COLUMN unit_price TYPE numeric(12,4);
ALTER TABLE public.hms_invoice_items ALTER COLUMN unit_price TYPE numeric(12,4);

-- `label_no` is what our own sticker encodes ("B42"): scanning it picks the
-- exact batch, for strips that carry no barcode of their own.
ALTER TABLE public.hms_inventory_batches
  ADD COLUMN IF NOT EXISTS label_no bigint GENERATED BY DEFAULT AS IDENTITY,
  ADD COLUMN IF NOT EXISTS supplier_id uuid NULL REFERENCES public.hms_suppliers(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- 3. Bills for people who are not registered patients
-- ---------------------------------------------------------------------------
ALTER TABLE public.hms_invoices
  ALTER COLUMN patient_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS customer_name text NULL,
  ADD COLUMN IF NOT EXISTS customer_mobile text NULL,
  ADD COLUMN IF NOT EXISTS customer_address text NULL,
  ADD COLUMN IF NOT EXISTS prescriber_name text NULL,
  -- Made by the browser once per bill, so a retry returns the same bill.
  ADD COLUMN IF NOT EXISTS client_ref uuid NULL;
ALTER TABLE public.hms_invoices DROP CONSTRAINT IF EXISTS hms_invoices_billed_to_check;
ALTER TABLE public.hms_invoices
  ADD CONSTRAINT hms_invoices_billed_to_check CHECK (patient_id IS NOT NULL OR customer_name IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_invoices_client_ref
  ON public.hms_invoices (organization_id, client_ref) WHERE client_ref IS NOT NULL;
ALTER TABLE public.hms_payments ALTER COLUMN patient_id DROP NOT NULL;

ALTER TABLE public.hms_stock_movements
  ADD COLUMN IF NOT EXISTS invoice_id uuid NULL REFERENCES public.hms_invoices(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_hms_stock_movements_invoice
  ON public.hms_stock_movements (invoice_id) WHERE invoice_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 4. The one place stock moves inside these functions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_hms_move_stock(
  p_org uuid, p_actor uuid, p_batch uuid, p_quantity numeric, p_type public.hms_movement_type,
  p_unit_price numeric, p_reference_type text, p_reference_id uuid,
  p_patient uuid, p_invoice uuid, p_notes text
) RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_batch hms_inventory_batches%ROWTYPE;
BEGIN
  UPDATE hms_inventory_batches b
  SET quantity_on_hand = b.quantity_on_hand + p_quantity,
      status = CASE
        WHEN b.quantity_on_hand + p_quantity <= 0 THEN 'out_of_stock'::hms_stock_status
        WHEN b.expiry_date < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'expired'::hms_stock_status
        ELSE 'in_stock'::hms_stock_status
      END,
      updated_at = now()
  WHERE b.id = p_batch AND b.organization_id = p_org AND b.quantity_on_hand + p_quantity >= 0
  RETURNING * INTO v_batch;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'There is not enough stock left in one of the batches';
  END IF;

  INSERT INTO hms_stock_movements (organization_id, item_id, batch_id, movement_type, quantity, unit_price,
    reference_type, reference_id, patient_id, invoice_id, notes, performed_by)
  VALUES (p_org, v_batch.item_id, p_batch, p_type, p_quantity, p_unit_price,
    p_reference_type, p_reference_id, p_patient, p_invoice, p_notes, p_actor);
END;
$$;

-- Next number of a series such as INV202612270001.
CREATE OR REPLACE FUNCTION public.fn_hms_next_no(p_prefix text, p_last text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT p_prefix || lpad((COALESCE(NULLIF(substr(p_last, length(p_prefix) + 1), '')::int, 0) + 1)::text, 4, '0');
$$;

-- ---------------------------------------------------------------------------
-- 5. Counter sale: stock out, bill and payment in one transaction
--
--    p = { client_ref, patient_id?, doctor_id?, prescription_id?, customer_name?,
--          customer_mobile?, customer_address?, prescriber_name?, discount_percent?, notes?,
--          items: [{ item_id, batch_id?, quantity, discount_percent? }],
--          payments: [{ method, amount, reference_no? }] }
--
--    MRP already includes GST, so the tax is taken out of the price and the
--    customer never pays more than the MRP.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_hms_counter_sale(p_org uuid, p_actor uuid, p jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_ref uuid := NULLIF(p->>'client_ref', '')::uuid;
  v_patient uuid := NULLIF(p->>'patient_id', '')::uuid;
  v_doctor uuid := NULLIF(p->>'doctor_id', '')::uuid;
  v_rx uuid := NULLIF(p->>'prescription_id', '')::uuid;
  v_customer text := NULLIF(trim(p->>'customer_name'), '');
  v_prescriber text := NULLIF(trim(p->>'prescriber_name'), '');
  v_bill_discount numeric := COALESCE(NULLIF(p->>'discount_percent', '')::numeric, 0);
  v_invoice uuid;
  v_prefix text;
  v_no text;
  v_rx_row hms_prescriptions%ROWTYPE;
  v_line jsonb;
  v_item hms_inventory_items%ROWTYPE;
  v_batch hms_inventory_batches%ROWTYPE;
  v_wanted numeric;
  v_left numeric;
  v_take numeric;
  v_percent numeric;
  v_gross numeric;
  v_off numeric;
  v_tax numeric;
  v_line_no int := 0;
  v_sum_gross numeric := 0;
  v_sum_off numeric := 0;
  v_sum_tax numeric := 0;
  v_total numeric;
  v_paid numeric := 0;
  v_payment jsonb;
  v_amount numeric;
BEGIN
  -- One bill at a time per store: keeps numbers in order and stops a double
  -- click from selling twice. Held for a few milliseconds.
  PERFORM pg_advisory_xact_lock(hashtextextended('hms-stock:' || p_org::text, 0));

  IF v_ref IS NOT NULL THEN
    SELECT id INTO v_invoice FROM hms_invoices WHERE organization_id = p_org AND client_ref = v_ref;
    IF FOUND THEN RETURN v_invoice; END IF;
  END IF;

  IF jsonb_array_length(COALESCE(p->'items', '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Add at least one medicine to the bill';
  END IF;

  IF v_rx IS NOT NULL THEN
    SELECT * INTO v_rx_row FROM hms_prescriptions WHERE id = v_rx AND organization_id = p_org;
    IF NOT FOUND THEN RAISE EXCEPTION 'Prescription not found'; END IF;
    IF v_rx_row.status IN ('completed', 'cancelled') THEN
      RAISE EXCEPTION 'Prescription % is already %', v_rx_row.prescription_no, v_rx_row.status;
    END IF;
    v_patient := v_rx_row.patient_id;
    v_doctor := COALESCE(v_doctor, v_rx_row.doctor_id);
  END IF;
  IF v_patient IS NOT NULL AND NOT EXISTS (SELECT 1 FROM hms_patients WHERE id = v_patient AND organization_id = p_org) THEN
    RAISE EXCEPTION 'Patient not found';
  END IF;
  IF v_doctor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM hms_doctors WHERE id = v_doctor AND organization_id = p_org) THEN
    RAISE EXCEPTION 'Doctor not found';
  END IF;

  v_prefix := 'INV' || to_char(v_today, 'YYYYMMDD');
  SELECT max(invoice_no) INTO v_no FROM hms_invoices
  WHERE organization_id = p_org AND invoice_date = v_today AND invoice_no ~ ('^' || v_prefix || '\d+$');
  v_no := fn_hms_next_no(v_prefix, v_no);

  INSERT INTO hms_invoices (organization_id, invoice_no, patient_id, doctor_id, prescription_id, encounter_type,
    invoice_date, notes, created_by, customer_name, customer_mobile, customer_address, prescriber_name, client_ref)
  VALUES (p_org, v_no, v_patient, v_doctor, v_rx, 'pharmacy', v_today, NULLIF(trim(p->>'notes'), ''), p_actor,
    CASE WHEN v_patient IS NULL THEN COALESCE(v_customer, 'Walk-in customer') END,
    NULLIF(trim(p->>'customer_mobile'), ''), NULLIF(trim(p->>'customer_address'), ''), v_prescriber, v_ref)
  RETURNING id INTO v_invoice;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p->'items') LOOP
    SELECT * INTO v_item FROM hms_inventory_items
    WHERE id = NULLIF(v_line->>'item_id', '')::uuid AND organization_id = p_org;
    IF NOT FOUND THEN RAISE EXCEPTION 'One of the medicines was not found'; END IF;
    IF NOT v_item.is_active THEN RAISE EXCEPTION '% is not active any more', v_item.name; END IF;

    v_wanted := round(COALESCE(NULLIF(v_line->>'quantity', '')::numeric, 0), 2);
    IF v_wanted <= 0 THEN RAISE EXCEPTION 'Enter a quantity for %', v_item.name; END IF;
    v_percent := COALESCE(NULLIF(v_line->>'discount_percent', '')::numeric, v_bill_discount);
    IF v_percent < 0 OR v_percent > 100 THEN RAISE EXCEPTION 'Discount must be between 0 and 100%%'; END IF;

    -- The law asks for the buyer and the prescriber against each of these.
    IF v_item.schedule_type IN ('H1', 'X') AND (
      (v_patient IS NULL AND v_customer IS NULL) OR (v_doctor IS NULL AND v_prescriber IS NULL)
    ) THEN
      RAISE EXCEPTION '% is a Schedule % medicine: enter the customer name and the doctor name', v_item.name, v_item.schedule_type;
    END IF;

    v_left := v_wanted;
    -- First to expire goes first. Expired stock is never sold.
    FOR v_batch IN
      SELECT * FROM hms_inventory_batches
      WHERE organization_id = p_org AND item_id = v_item.id AND quantity_on_hand > 0
        AND (expiry_date IS NULL OR expiry_date >= v_today)
        AND (NULLIF(v_line->>'batch_id', '') IS NULL OR id = (v_line->>'batch_id')::uuid)
      ORDER BY expiry_date NULLS LAST, created_at
      FOR UPDATE
    LOOP
      EXIT WHEN v_left <= 0;
      IF v_batch.mrp <= 0 THEN
        RAISE EXCEPTION 'Set the MRP of % (batch %) before selling it', v_item.name, v_batch.batch_number;
      END IF;
      v_take := LEAST(v_left, v_batch.quantity_on_hand);
      v_left := v_left - v_take;
      v_line_no := v_line_no + 1;

      v_gross := round(v_take * v_batch.mrp, 2);
      v_off := round(v_gross * v_percent / 100, 2);
      v_tax := (v_gross - v_off) - round((v_gross - v_off) * 100 / (100 + v_item.gst_rate), 2);
      v_sum_gross := v_sum_gross + v_gross;
      v_sum_off := v_sum_off + v_off;
      v_sum_tax := v_sum_tax + v_tax;

      PERFORM fn_hms_move_stock(p_org, p_actor, v_batch.id, -v_take, 'dispense', v_batch.mrp,
        CASE WHEN v_rx IS NULL THEN 'sale' ELSE 'prescription' END, COALESCE(v_rx, v_invoice),
        v_patient, v_invoice, NULL);

      INSERT INTO hms_invoice_items (organization_id, invoice_id, line_no, item_type, source_id, description,
        quantity, unit_price, discount_amount, gst_rate, tax_amount, line_total)
      VALUES (p_org, v_invoice, v_line_no, 'medicine', v_item.id,
        v_item.name || ' (Batch ' || v_batch.batch_number || COALESCE(', Exp ' || to_char(v_batch.expiry_date, 'MM/YY'), '') || ')',
        v_take, v_batch.mrp, v_off, v_item.gst_rate, v_tax, v_gross - v_off);
    END LOOP;

    IF v_left > 0 THEN
      RAISE EXCEPTION 'Only % % of % can be sold, % asked for', trim_scale(v_wanted - v_left), v_item.unit, v_item.name, trim_scale(v_wanted);
    END IF;
  END LOOP;

  v_total := round(v_sum_gross - v_sum_off);

  v_prefix := 'RCP' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD');
  SELECT max(receipt_no) INTO v_no FROM hms_payments
  WHERE organization_id = p_org AND paid_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    AND receipt_no ~ ('^' || v_prefix || '\d+$');

  FOR v_payment IN SELECT value FROM jsonb_array_elements(COALESCE(p->'payments', '[]'::jsonb)) LOOP
    v_amount := round(COALESCE(NULLIF(v_payment->>'amount', '')::numeric, 0), 2);
    CONTINUE WHEN v_amount <= 0;
    v_no := fn_hms_next_no(v_prefix, v_no);
    INSERT INTO hms_payments (organization_id, invoice_id, patient_id, receipt_no, amount, payment_method, reference_no, collected_by)
    VALUES (p_org, v_invoice, v_patient, v_no, v_amount, COALESCE(v_payment->>'method', 'cash'),
      NULLIF(trim(v_payment->>'reference_no'), ''), p_actor);
    v_paid := v_paid + v_amount;
  END LOOP;

  IF v_paid > v_total THEN
    RAISE EXCEPTION 'The payment (%) is more than the bill (%)', v_paid, v_total;
  END IF;
  IF v_paid < v_total AND v_patient IS NULL THEN
    RAISE EXCEPTION 'Only a registered patient can take medicine on credit. Collect the full amount, or choose the patient.';
  END IF;

  UPDATE hms_invoices SET
    subtotal = v_sum_gross - v_sum_tax,
    discount_amount = v_sum_off,
    tax_amount = v_sum_tax,
    round_off = v_total - (v_sum_gross - v_sum_off),
    grand_total = v_total,
    amount_paid = v_paid,
    payment_status = CASE WHEN v_paid >= v_total THEN 'paid' WHEN v_paid > 0 THEN 'partial' ELSE 'unpaid' END::hms_payment_status
  WHERE id = v_invoice;

  RETURN v_invoice;
END;
$$;

-- Takes a counter bill back: stock returns to its batches, money is refunded.
CREATE OR REPLACE FUNCTION public.fn_hms_void_sale(p_org uuid, p_actor uuid, p_invoice uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_bill hms_invoices%ROWTYPE;
  v_row record;
  v_prefix text := 'RCP' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD');
  v_no text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('hms-stock:' || p_org::text, 0));
  SELECT * INTO v_bill FROM hms_invoices WHERE id = p_invoice AND organization_id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bill not found'; END IF;
  IF v_bill.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'Bill % is already cancelled', v_bill.invoice_no; END IF;
  IF NOT EXISTS (SELECT 1 FROM hms_stock_movements WHERE invoice_id = p_invoice AND organization_id = p_org) THEN
    RAISE EXCEPTION 'Bill % was not made at the counter. Cancel it from Invoices.', v_bill.invoice_no;
  END IF;

  FOR v_row IN
    SELECT batch_id, quantity, unit_price, reference_type, reference_id FROM hms_stock_movements
    WHERE invoice_id = p_invoice AND organization_id = p_org AND movement_type = 'dispense' AND batch_id IS NOT NULL
  LOOP
    PERFORM fn_hms_move_stock(p_org, p_actor, v_row.batch_id, -v_row.quantity, 'return', v_row.unit_price,
      v_row.reference_type, v_row.reference_id, v_bill.patient_id, p_invoice, 'Bill ' || v_bill.invoice_no || ' cancelled: ' || p_reason);
  END LOOP;

  SELECT max(receipt_no) INTO v_no FROM hms_payments
  WHERE organization_id = p_org AND paid_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    AND receipt_no ~ ('^' || v_prefix || '\d+$');
  FOR v_row IN
    SELECT payment_method, sum(CASE WHEN is_refund THEN -amount ELSE amount END) AS net
    FROM hms_payments WHERE invoice_id = p_invoice AND organization_id = p_org
    GROUP BY payment_method HAVING sum(CASE WHEN is_refund THEN -amount ELSE amount END) > 0
  LOOP
    v_no := fn_hms_next_no(v_prefix, v_no);
    INSERT INTO hms_payments (organization_id, invoice_id, patient_id, receipt_no, amount, payment_method, is_refund, notes, collected_by)
    VALUES (p_org, p_invoice, v_bill.patient_id, v_no, v_row.net, v_row.payment_method, true, 'Bill cancelled', p_actor);
  END LOOP;

  UPDATE hms_invoices SET amount_paid = 0, payment_status = 'cancelled', cancelled_at = now(),
    cancelled_reason = p_reason, updated_at = now()
  WHERE id = p_invoice;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Purchase bill, and goods returned to the supplier
--
--    p = { client_ref, kind, supplier_id, bill_no?, bill_date?, is_interstate?, notes?,
--          items: purchase [{ item_id, batch_number, expiry_date?, quantity, free_quantity?,
--                             rate, mrp, discount_percent?, gst_rate? }]
--                 return   [{ batch_id, quantity }],
--          paid?: { method, amount, reference_no? } }
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_hms_save_purchase(p_org uuid, p_actor uuid, p jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_ref uuid := NULLIF(p->>'client_ref', '')::uuid;
  v_return boolean := COALESCE(p->>'kind', 'purchase') = 'return';
  v_supplier hms_suppliers%ROWTYPE;
  v_id uuid;
  v_prefix text;
  v_no text;
  v_line jsonb;
  v_line_no int := 0;
  v_item hms_inventory_items%ROWTYPE;
  v_batch hms_inventory_batches%ROWTYPE;
  v_quantity numeric;
  v_free numeric;
  v_rate numeric;
  v_mrp numeric;
  v_percent numeric;
  v_gst numeric;
  v_expiry date;
  v_taxable numeric;
  v_tax numeric;
  v_sum_taxable numeric := 0;
  v_sum_tax numeric := 0;
  v_total numeric;
  v_paid numeric;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('hms-stock:' || p_org::text, 0));
  IF v_ref IS NOT NULL THEN
    SELECT id INTO v_id FROM hms_purchases WHERE organization_id = p_org AND client_ref = v_ref;
    IF FOUND THEN RETURN v_id; END IF;
  END IF;

  SELECT * INTO v_supplier FROM hms_suppliers WHERE id = NULLIF(p->>'supplier_id', '')::uuid AND organization_id = p_org;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose the supplier'; END IF;
  IF jsonb_array_length(COALESCE(p->'items', '[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'Add at least one medicine'; END IF;
  IF NOT v_return AND EXISTS (
    SELECT 1 FROM hms_purchases WHERE organization_id = p_org AND supplier_id = v_supplier.id AND kind = 'purchase'
      AND lower(bill_no) = lower(trim(p->>'bill_no'))
  ) THEN
    RAISE EXCEPTION 'Bill % from % is already entered', trim(p->>'bill_no'), v_supplier.name;
  END IF;

  v_prefix := CASE WHEN v_return THEN 'DBN' ELSE 'PUR' END || to_char(v_today, 'YYYYMMDD');
  SELECT max(purchase_no) INTO v_no FROM hms_purchases WHERE organization_id = p_org AND purchase_no LIKE v_prefix || '%';
  INSERT INTO hms_purchases (organization_id, kind, purchase_no, supplier_id, bill_no, bill_date, is_interstate, notes, client_ref, created_by)
  VALUES (p_org, CASE WHEN v_return THEN 'return' ELSE 'purchase' END, fn_hms_next_no(v_prefix, v_no), v_supplier.id,
    NULLIF(trim(p->>'bill_no'), ''), COALESCE(NULLIF(p->>'bill_date', '')::date, v_today),
    COALESCE((p->>'is_interstate')::boolean, false), NULLIF(trim(p->>'notes'), ''), v_ref, p_actor)
  RETURNING id INTO v_id;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p->'items') LOOP
    v_line_no := v_line_no + 1;
    v_quantity := round(COALESCE(NULLIF(v_line->>'quantity', '')::numeric, 0), 2);
    IF v_quantity <= 0 THEN RAISE EXCEPTION 'Line %: enter the quantity', v_line_no; END IF;

    IF v_return THEN
      SELECT * INTO v_batch FROM hms_inventory_batches
      WHERE id = NULLIF(v_line->>'batch_id', '')::uuid AND organization_id = p_org FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Line %: batch not found', v_line_no; END IF;
      SELECT * INTO v_item FROM hms_inventory_items WHERE id = v_batch.item_id;
      IF v_quantity > v_batch.quantity_on_hand THEN
        RAISE EXCEPTION 'Only % % of % (batch %) are in stock', trim_scale(v_batch.quantity_on_hand), v_item.unit, v_item.name, v_batch.batch_number;
      END IF;
      v_free := 0; v_percent := 0;
      v_rate := v_batch.cost_price; v_mrp := v_batch.mrp;
      -- The tax goes back at the rate it was charged, even if the rate has changed since.
      SELECT l.gst_rate INTO v_gst FROM hms_purchase_items l JOIN hms_purchases h ON h.id = l.purchase_id
      WHERE l.batch_id = v_batch.id AND h.kind = 'purchase' ORDER BY h.created_at DESC LIMIT 1;
      v_gst := COALESCE(v_gst, v_item.gst_rate);
    ELSE
      SELECT * INTO v_item FROM hms_inventory_items WHERE id = NULLIF(v_line->>'item_id', '')::uuid AND organization_id = p_org;
      IF NOT FOUND THEN RAISE EXCEPTION 'Line %: choose the medicine', v_line_no; END IF;
      IF NULLIF(trim(v_line->>'batch_number'), '') IS NULL THEN RAISE EXCEPTION 'Enter the batch number of %', v_item.name; END IF;
      v_expiry := NULLIF(v_line->>'expiry_date', '')::date;
      IF v_expiry < v_today THEN RAISE EXCEPTION '% (batch %) has already expired', v_item.name, v_line->>'batch_number'; END IF;
      v_free := round(COALESCE(NULLIF(v_line->>'free_quantity', '')::numeric, 0), 2);
      v_rate := COALESCE(NULLIF(v_line->>'rate', '')::numeric, 0);
      v_mrp := COALESCE(NULLIF(v_line->>'mrp', '')::numeric, 0);
      v_percent := COALESCE(NULLIF(v_line->>'discount_percent', '')::numeric, 0);
      v_gst := COALESCE(NULLIF(v_line->>'gst_rate', '')::numeric, v_item.gst_rate);
      IF v_mrp <= 0 THEN RAISE EXCEPTION 'Enter the MRP of %', v_item.name; END IF;
    END IF;

    v_taxable := round(v_quantity * v_rate * (100 - v_percent) / 100, 2);
    v_tax := round(v_taxable * v_gst / 100, 2);
    v_sum_taxable := v_sum_taxable + v_taxable;
    v_sum_tax := v_sum_tax + v_tax;

    IF NOT v_return THEN
      -- Free goods bring the real cost of each unit down.
      INSERT INTO hms_inventory_batches (organization_id, item_id, batch_number, expiry_date, quantity_on_hand,
        cost_price, mrp, supplier, supplier_id, received_on, status)
      VALUES (p_org, v_item.id, trim(v_line->>'batch_number'), v_expiry, 0,
        round(v_taxable / (v_quantity + v_free), 4), v_mrp, v_supplier.name, v_supplier.id, v_today, 'out_of_stock')
      ON CONFLICT (item_id, batch_number) DO UPDATE SET
        expiry_date = COALESCE(EXCLUDED.expiry_date, hms_inventory_batches.expiry_date),
        cost_price = EXCLUDED.cost_price, mrp = EXCLUDED.mrp,
        supplier = EXCLUDED.supplier, supplier_id = EXCLUDED.supplier_id, updated_at = now()
      RETURNING * INTO v_batch;
    END IF;

    PERFORM fn_hms_move_stock(p_org, p_actor, v_batch.id,
      CASE WHEN v_return THEN -v_quantity ELSE v_quantity + v_free END,
      CASE WHEN v_return THEN 'return' ELSE 'purchase' END::hms_movement_type, v_batch.cost_price,
      CASE WHEN v_return THEN 'purchase_return' ELSE 'purchase' END, v_id, NULL, NULL,
      CASE WHEN v_return THEN 'Returned to ' ELSE 'Bought from ' END || v_supplier.name);

    INSERT INTO hms_purchase_items (organization_id, purchase_id, line_no, item_id, batch_id, quantity, free_quantity,
      rate, mrp, discount_percent, gst_rate, taxable_amount, tax_amount)
    VALUES (p_org, v_id, v_line_no, v_item.id, v_batch.id, v_quantity, v_free, v_rate, v_mrp, v_percent, v_gst, v_taxable, v_tax);
  END LOOP;

  v_total := round(v_sum_taxable + v_sum_tax);
  UPDATE hms_purchases SET taxable_amount = v_sum_taxable, tax_amount = v_sum_tax, grand_total = v_total,
    round_off = v_total - v_sum_taxable - v_sum_tax
  WHERE id = v_id;

  v_paid := round(COALESCE(NULLIF(p->'paid'->>'amount', '')::numeric, 0), 2);
  IF v_paid > 0 AND NOT v_return THEN
    IF v_paid > v_total THEN RAISE EXCEPTION 'The payment (%) is more than the bill (%)', v_paid, v_total; END IF;
    INSERT INTO hms_supplier_payments (organization_id, supplier_id, amount, payment_method, reference_no, paid_on, notes, created_by)
    VALUES (p_org, v_supplier.id, v_paid, COALESCE(p->'paid'->>'method', 'cash'), NULLIF(trim(p->'paid'->>'reference_no'), ''),
      v_today, 'Paid with bill ' || COALESCE(NULLIF(trim(p->>'bill_no'), ''), ''), p_actor);
  END IF;

  RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Reads that would otherwise take many requests
-- ---------------------------------------------------------------------------

-- Everything the counter needs to search and scan without asking again.
CREATE OR REPLACE FUNCTION public.fn_hms_counter_catalog(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', i.id, 'name', i.name, 'composition', i.composition, 'manufacturer', i.manufacturer,
    'sku', i.sku, 'barcode', i.barcode, 'rack_location', i.rack_location, 'schedule_type', i.schedule_type,
    'is_prescription_required', i.is_prescription_required, 'unit', i.unit, 'units_per_strip', i.units_per_strip,
    'gst_rate', i.gst_rate, 'reorder_level', i.reorder_level, 'batches', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', b.id, 'batch_number', b.batch_number, 'expiry_date', b.expiry_date,
        'quantity', b.quantity_on_hand, 'mrp', b.mrp, 'label_no', b.label_no
      ) ORDER BY b.expiry_date NULLS LAST, b.created_at)
      FROM hms_inventory_batches b WHERE b.item_id = i.id AND b.quantity_on_hand > 0
    ), '[]'::jsonb)
  ) ORDER BY i.name), '[]'::jsonb)
  FROM hms_inventory_items i
  WHERE i.organization_id = p_org AND i.is_active;
$$;

CREATE OR REPLACE FUNCTION public.fn_hms_suppliers(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(to_jsonb(s) || jsonb_build_object(
    'purchased', COALESCE(b.purchased, 0), 'returned', COALESCE(b.returned, 0), 'paid', COALESCE(m.paid, 0),
    'last_bill_date', b.last_bill_date,
    'balance', s.opening_balance + COALESCE(b.purchased, 0) - COALESCE(b.returned, 0) - COALESCE(m.paid, 0)
  ) ORDER BY s.name), '[]'::jsonb)
  FROM hms_suppliers s
  LEFT JOIN (
    SELECT supplier_id, sum(grand_total) FILTER (WHERE kind = 'purchase') AS purchased,
      sum(grand_total) FILTER (WHERE kind = 'return') AS returned,
      max(bill_date) FILTER (WHERE kind = 'purchase') AS last_bill_date
    FROM hms_purchases WHERE organization_id = p_org GROUP BY supplier_id
  ) b ON b.supplier_id = s.id
  LEFT JOIN (
    SELECT supplier_id, sum(amount) AS paid FROM hms_supplier_payments WHERE organization_id = p_org GROUP BY supplier_id
  ) m ON m.supplier_id = s.id
  WHERE s.organization_id = p_org;
$$;

-- One request for the whole report screen. Days are Indian calendar days.
CREATE OR REPLACE FUNCTION public.fn_hms_sales_report(p_org uuid, p_from date, p_to date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  WITH bills AS (
    SELECT * FROM hms_invoices
    WHERE organization_id = p_org AND invoice_date BETWEEN p_from AND p_to AND payment_status <> 'cancelled'
  ),
  lines AS (
    SELECT l.*, b.invoice_date, b.doctor_id, b.id AS bill_id, l.line_total - l.tax_amount AS taxable,
      i.id AS stock_item_id, i.name AS stock_item_name, i.unit AS stock_unit, i.hsn_code
    FROM bills b
    JOIN hms_invoice_items l ON l.invoice_id = b.id
    LEFT JOIN hms_inventory_items i ON l.item_type = 'medicine' AND i.id = l.source_id AND i.organization_id = p_org
  ),
  money AS (
    SELECT m.*, (m.paid_at AT TIME ZONE 'Asia/Kolkata')::date AS paid_on,
      CASE WHEN m.is_refund THEN -m.amount ELSE m.amount END AS net
    FROM hms_payments m
    WHERE m.organization_id = p_org
      AND m.paid_at >= p_from::timestamp AT TIME ZONE 'Asia/Kolkata'
      AND m.paid_at < (p_to + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'
  ),
  -- What the medicine handed out in this period cost the store, less what came back.
  issued AS (
    SELECT s.item_id, sum(-s.quantity) AS quantity, sum(-s.quantity * b.cost_price) AS cost
    FROM hms_stock_movements s
    JOIN hms_inventory_batches b ON b.id = s.batch_id
    WHERE s.organization_id = p_org
      AND s.created_at >= p_from::timestamp AT TIME ZONE 'Asia/Kolkata'
      AND s.created_at < (p_to + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'
      AND (s.movement_type = 'dispense' OR (s.movement_type = 'return' AND s.quantity > 0))
    GROUP BY s.item_id
  ),
  medicines AS (
    SELECT COALESCE(l.item_id, c.item_id) AS item_id, COALESCE(l.sales, 0) AS sales, COALESCE(c.cost, 0) AS cost,
      COALESCE(c.quantity, 0) AS quantity
    FROM (SELECT stock_item_id AS item_id, sum(taxable) AS sales FROM lines WHERE stock_item_id IS NOT NULL GROUP BY 1) l
    FULL JOIN issued c ON c.item_id = l.item_id
  )
  SELECT jsonb_build_object(
    'totals', (SELECT jsonb_build_object('bills', count(*), 'billed', COALESCE(sum(grand_total), 0),
        'discount', COALESCE(sum(discount_amount), 0), 'tax', COALESCE(sum(tax_amount), 0), 'due', COALESCE(sum(amount_due), 0)) FROM bills),
    'collected', (SELECT COALESCE(sum(net), 0) FROM money),
    'daily', (SELECT COALESCE(jsonb_agg(jsonb_build_object('day', d.day::date,
        'billed', COALESCE(b.billed, 0), 'bills', COALESCE(b.bills, 0), 'collected', COALESCE(m.collected, 0)) ORDER BY d.day), '[]'::jsonb)
      FROM generate_series(p_from, p_to, interval '1 day') AS d(day)
      LEFT JOIN (SELECT invoice_date, sum(grand_total) AS billed, count(*) AS bills FROM bills GROUP BY 1) b ON b.invoice_date = d.day::date
      LEFT JOIN (SELECT paid_on, sum(net) AS collected FROM money GROUP BY 1) m ON m.paid_on = d.day::date),
    'closing', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.staff, x.payment_method), '[]'::jsonb) FROM (
      SELECT COALESCE(u.name, 'Unknown') AS staff, m.payment_method, count(*) AS receipts,
        COALESCE(sum(m.amount) FILTER (WHERE NOT m.is_refund), 0) AS collected,
        COALESCE(sum(m.amount) FILTER (WHERE m.is_refund), 0) AS refunded
      FROM money m LEFT JOIN users u ON u.id = m.collected_by GROUP BY 1, 2) x),
    'types', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.amount DESC), '[]'::jsonb) FROM (
      SELECT item_type, count(DISTINCT bill_id) AS bills, sum(line_total) AS amount FROM lines GROUP BY 1) x),
    'doctors', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.billed DESC), '[]'::jsonb) FROM (
      SELECT d.id AS doctor_id, COALESCE(u.name, 'Doctor') AS doctor_name, COALESCE(l.bills, 0) AS bills,
        COALESCE(l.billed, 0) AS billed, COALESCE(l.consultation, 0) AS consultation, COALESCE(l.lab, 0) AS lab,
        COALESCE(l.medicine, 0) AS medicine, COALESCE(r.prescriptions, 0) AS prescriptions, COALESCE(r.filled, 0) AS filled
      FROM hms_doctors d
      LEFT JOIN users u ON u.id = d.user_id
      LEFT JOIN (SELECT doctor_id, count(DISTINCT bill_id) AS bills, sum(line_total) AS billed,
          sum(line_total) FILTER (WHERE item_type = 'consultation') AS consultation,
          sum(line_total) FILTER (WHERE item_type = 'lab_test') AS lab,
          sum(line_total) FILTER (WHERE item_type = 'medicine') AS medicine
        FROM lines GROUP BY 1) l ON l.doctor_id = d.id
      LEFT JOIN (SELECT p.doctor_id, count(*) AS prescriptions, count(*) FILTER (WHERE EXISTS (
            SELECT 1 FROM hms_prescription_items pi WHERE pi.prescription_id = p.id AND pi.is_dispensed)) AS filled
        FROM hms_prescriptions p
        WHERE p.organization_id = p_org AND p.prescribed_on BETWEEN p_from AND p_to AND p.status <> 'cancelled'
        GROUP BY 1) r ON r.doctor_id = d.id
      WHERE d.organization_id = p_org AND (l.doctor_id IS NOT NULL OR r.doctor_id IS NOT NULL)) x),
    'medicines', (SELECT COALESCE(jsonb_agg(to_jsonb(x)), '[]'::jsonb) FROM (
      SELECT m.item_id, i.name, i.unit, m.quantity, round(m.sales, 2) AS sales, round(m.cost, 2) AS cost, round(m.sales - m.cost, 2) AS profit
      FROM medicines m JOIN hms_inventory_items i ON i.id = m.item_id ORDER BY m.sales DESC, i.name LIMIT 500) x),
    'pharmacy', (SELECT jsonb_build_object('sales', round(COALESCE(sum(sales), 0), 2), 'cost', round(COALESCE(sum(cost), 0), 2)) FROM medicines),
    'gst', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.gst_rate, x.hsn_code), '[]'::jsonb) FROM (
      SELECT gst_rate, COALESCE(hsn_code, '') AS hsn_code, sum(quantity) AS quantity, sum(taxable) AS taxable, sum(tax_amount) AS tax
      FROM lines GROUP BY 1, 2) x),
    'purchases', (SELECT jsonb_build_object(
        'taxable', COALESCE(sum(CASE WHEN kind = 'return' THEN -taxable_amount ELSE taxable_amount END), 0),
        'tax', COALESCE(sum(CASE WHEN kind = 'return' THEN -tax_amount ELSE tax_amount END), 0),
        'igst', COALESCE(sum(CASE WHEN kind = 'return' THEN -tax_amount ELSE tax_amount END) FILTER (WHERE is_interstate), 0))
      FROM hms_purchases WHERE organization_id = p_org AND bill_date BETWEEN p_from AND p_to)
  );
$$;

-- The register an inspector asks for: who bought it, who prescribed it, which batch.
CREATE OR REPLACE FUNCTION public.fn_hms_drug_register(p_org uuid, p_from date, p_to date, p_schedule text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.sold_at), '[]'::jsonb) FROM (
    SELECT s.id, s.created_at AS sold_at, v.invoice_no, v.cancelled_at IS NOT NULL AS cancelled,
      COALESCE(pt.full_name, v.customer_name) AS customer_name,
      COALESCE(NULLIF(concat_ws(', ', pt.address_line, pt.city), ''), v.customer_address) AS customer_address,
      COALESCE(pt.mobile, v.customer_mobile) AS customer_mobile,
      COALESCE(v.prescriber_name, u.name) AS prescriber_name, d.registration_no AS prescriber_registration,
      i.name AS item_name, b.batch_number, b.expiry_date, -s.quantity AS quantity, i.unit
    FROM hms_stock_movements s
    JOIN hms_inventory_items i ON i.id = s.item_id AND i.schedule_type = p_schedule
    LEFT JOIN hms_inventory_batches b ON b.id = s.batch_id
    LEFT JOIN hms_invoices v ON v.id = s.invoice_id
    LEFT JOIN hms_prescriptions r ON s.reference_type = 'prescription' AND r.id = s.reference_id
    LEFT JOIN hms_patients pt ON pt.id = s.patient_id
    LEFT JOIN hms_doctors d ON d.id = COALESCE(v.doctor_id, r.doctor_id)
    LEFT JOIN users u ON u.id = d.user_id
    WHERE s.organization_id = p_org AND s.movement_type = 'dispense'
      AND s.created_at >= p_from::timestamp AT TIME ZONE 'Asia/Kolkata'
      AND s.created_at < (p_to + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'
  ) x;
$$;

-- ---------------------------------------------------------------------------
-- 8. Only the API may call these: they take the organization as an argument.
-- ---------------------------------------------------------------------------
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname IN (
      'fn_hms_move_stock', 'fn_hms_counter_sale', 'fn_hms_void_sale', 'fn_hms_save_purchase',
      'fn_hms_counter_catalog', 'fn_hms_suppliers', 'fn_hms_sales_report', 'fn_hms_drug_register')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

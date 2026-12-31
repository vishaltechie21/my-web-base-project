-- 112: sending goods to customers. A dispatch takes finished products out of stock, a
-- return brings them back at the cost they left with, and bills and credit notes go
-- through the voucher functions of Accounts (099). No new tables. Run after 111.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

-- As in 110, and two more:
--   "set_qty" with "any_lot"  counted in all lots together
--   "return_of"               comes back from a dispatch, with the lot and cost it left with
CREATE OR REPLACE FUNCTION public.fn_fac_resolve_moves(p_org uuid, p_moves jsonb)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_out jsonb := '[]'; v_move jsonb; v_row public.fac_stock; v_have public.fac_stock;
  v_left numeric; v_take numeric; v_cost numeric; v_sent jsonb := '[]'; n bigint; v_back record;
BEGIN
  FOR v_move IN SELECT m FROM jsonb_array_elements(p_moves) m LOOP
    -- Counted in all lots together: what is missing leaves the oldest, what is extra has no lot.
    IF v_move ? 'set_qty' AND COALESCE((v_move->>'any_lot')::boolean, false) THEN
      SELECT (v_move->>'set_qty')::numeric - COALESCE(sum(qty), 0), sum(value) / NULLIF(sum(qty), 0) INTO v_left, v_cost FROM public.fac_stock
      WHERE organization_id = p_org AND item_id = (v_move->>'item_id')::uuid AND size = COALESCE(v_move->>'size', '')
        AND place_id = (v_move->>'place_id')::uuid;
      CONTINUE WHEN v_left = 0;
      v_move := (v_move - 'set_qty') || jsonb_build_object('qty', v_left);
      IF v_left > 0 THEN
        v_move := (v_move - 'any_lot') || jsonb_build_object('unit_cost', COALESCE((v_move->>'unit_cost')::numeric, v_cost,
          (SELECT sum(value) / NULLIF(sum(qty), 0) FROM public.fac_stock WHERE organization_id = p_org AND item_id = (v_move->>'item_id')::uuid), 0));
      END IF;
    END IF;

    IF v_move ? 'return_of' THEN
      v_left := (v_move->>'qty')::numeric;
      FOR v_back IN
        SELECT o.lot, sum(o.value) / sum(o.qty) AS cost, -sum(o.qty) - COALESCE((
          SELECT sum(r.qty) FROM public.fac_movements r JOIN public.fac_documents d ON d.id = r.document_id
          WHERE d.parent_id = (v_move->>'return_of')::uuid AND d.kind = 'sales_return' AND r.item_id = (v_move->>'item_id')::uuid
            AND r.size = COALESCE(v_move->>'size', '') AND r.lot = o.lot), 0) AS qty
        FROM public.fac_movements o WHERE o.organization_id = p_org AND o.document_id = (v_move->>'return_of')::uuid
          AND o.item_id = (v_move->>'item_id')::uuid AND o.size = COALESCE(v_move->>'size', '') AND o.reverses_id IS NULL
        GROUP BY o.lot ORDER BY max(o.id) DESC
      LOOP
        v_take := LEAST(v_left, v_back.qty);
        CONTINUE WHEN v_take <= 0;
        v_out := v_out || jsonb_build_array((v_move - 'return_of') || jsonb_build_object('lot', v_back.lot, 'qty', v_take, 'unit_cost', v_back.cost));
        v_left := v_left - v_take;
      END LOOP;
      IF v_left > 0 THEN RAISE EXCEPTION 'More comes back than was sent' USING ERRCODE = 'P0001'; END IF;

    ELSIF v_move ? 'set_qty' THEN
      v_have := NULL;
      SELECT * INTO v_have FROM public.fac_stock
      WHERE organization_id = p_org AND item_id = (v_move->>'item_id')::uuid AND size = COALESCE(v_move->>'size', '')
        AND lot = COALESCE(v_move->>'lot', '') AND place_id = (v_move->>'place_id')::uuid;
      v_left := (v_move->>'set_qty')::numeric - COALESCE(v_have.qty, 0);
      CONTINUE WHEN v_left = 0;
      -- Extra stock found is valued like the rest of the same item.
      v_cost := COALESCE((v_move->>'unit_cost')::numeric, v_have.value / NULLIF(v_have.qty, 0),
        (SELECT sum(value) / NULLIF(sum(qty), 0) FROM public.fac_stock
         WHERE organization_id = p_org AND item_id = (v_move->>'item_id')::uuid), 0);
      v_out := v_out || jsonb_build_array((v_move - 'set_qty') || jsonb_build_object('qty', v_left, 'unit_cost', v_cost));

    ELSIF COALESCE((v_move->>'any_lot')::boolean, false) AND (v_move->>'qty')::numeric < 0 THEN
      v_left := -(v_move->>'qty')::numeric;
      FOR v_row IN
        SELECT * FROM public.fac_stock
        WHERE organization_id = p_org AND item_id = (v_move->>'item_id')::uuid AND size = COALESCE(v_move->>'size', '')
          AND place_id = (v_move->>'place_id')::uuid AND qty > 0
        ORDER BY expires_on NULLS LAST, first_in, lot
      LOOP
        EXIT WHEN v_left <= 0;
        -- An earlier line of the same document may already have used part of this lot.
        SELECT v_row.qty + COALESCE(sum((o->>'qty')::numeric), 0) INTO v_take FROM jsonb_array_elements(v_out) o
        WHERE o->>'item_id' = v_move->>'item_id' AND COALESCE(o->>'size', '') = v_row.size
          AND COALESCE(o->>'lot', '') = v_row.lot AND o->>'place_id' = v_move->>'place_id' AND (o->>'qty')::numeric < 0;
        v_take := LEAST(v_take, v_left);
        CONTINUE WHEN v_take <= 0;
        v_out := v_out || jsonb_build_array((v_move - 'any_lot') || jsonb_build_object('lot', v_row.lot, 'qty', -v_take));
        v_left := v_left - v_take;
      END LOOP;
      IF v_left > 0 THEN
        RAISE EXCEPTION 'Not enough stock of %: have %, need %',
          (SELECT name FROM public.fac_masters WHERE id = (v_move->>'item_id')::uuid AND organization_id = p_org),
          trim_scale(-(v_move->>'qty')::numeric - v_left), trim_scale(-(v_move->>'qty')::numeric) USING ERRCODE = 'P0001';
      END IF;

    ELSE
      v_out := v_out || jsonb_build_array(v_move);
    END IF;
  END LOOP;

  FOR v_move, n IN SELECT m, o FROM jsonb_array_elements(v_out) WITH ORDINALITY AS t(m, o) LOOP
    IF v_move ? 'to_place_id' THEN
      v_sent := v_sent || jsonb_build_array(
        (v_move - 'to_place_id' - 'unit_charge') || jsonb_build_object('group', 'sent' || n),
        (v_move - 'to_place_id' - 'unit_charge') || jsonb_build_object('group', 'sent' || n, 'absorb', true,
          'place_id', v_move->'to_place_id', 'qty', -(v_move->>'qty')::numeric,
          'extra_cost', round(-(v_move->>'qty')::numeric * COALESCE((v_move->>'unit_charge')::numeric, 0), 2),
          'expires_on', (SELECT expires_on FROM public.fac_stock WHERE organization_id = p_org AND item_id = (v_move->>'item_id')::uuid
            AND size = COALESCE(v_move->>'size', '') AND lot = COALESCE(v_move->>'lot', '') AND place_id = (v_move->>'place_id')::uuid)));
    ELSE v_sent := v_sent || jsonb_build_array(v_move); END IF;
  END LOOP;
  RETURN v_sent;
END $$;

-- As in 110, and for customer orders and what comes back from a dispatch.
CREATE OR REPLACE FUNCTION public.fn_fac_progress(p_org uuid, p_parent uuid, p_done jsonb, p_sign int, p_tolerance numeric)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_lines jsonb; v_status text; v_over text; v_progress numeric; v_kind text;
BEGIN
  SELECT lines, status, kind INTO v_lines, v_status, v_kind FROM public.fac_documents
  WHERE id = p_parent AND organization_id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Linked document not found' USING ERRCODE = 'P0002'; END IF;
  IF v_status IN ('draft', 'cancelled') THEN RAISE EXCEPTION 'Linked document is %', v_status USING ERRCODE = 'P0001'; END IF;

  SELECT jsonb_agg(l || jsonb_build_object('done', COALESCE((l->>'done')::numeric, 0) + p_sign * COALESCE(d.qty, 0)) ORDER BY n)
    INTO v_lines
  FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS t(l, n)
  LEFT JOIN (SELECT (x->>'line')::int AS line, sum((x->>'qty')::numeric) AS qty
             FROM jsonb_array_elements(p_done) x GROUP BY 1) d ON d.line = (l->>'line')::int;

  SELECT l->>'line' INTO v_over FROM jsonb_array_elements(v_lines) l
  WHERE (l->>'done')::numeric > (l->>'qty')::numeric * (1 + p_tolerance / 100) LIMIT 1;
  IF v_over IS NOT NULL AND p_sign > 0 THEN
    RAISE EXCEPTION 'Line % would be more than %', v_over, CASE WHEN v_kind IN ('jobwork_out', 'dispatch') THEN 'was sent' ELSE 'ordered' END USING ERRCODE = 'P0001';
  END IF;

  -- Cut off, not rounded: 2,999 of 3,000 must not close the order.
  SELECT trunc(CASE WHEN v_kind IN ('work_order', 'sales_order', 'dispatch')
      THEN sum(LEAST((l->>'done')::numeric, (l->>'qty')::numeric)) / sum((l->>'qty')::numeric)
      ELSE avg(LEAST((l->>'done')::numeric / (l->>'qty')::numeric, 1)) END * 100, 1) INTO v_progress
  FROM jsonb_array_elements(v_lines) l;
  UPDATE public.fac_documents SET lines = v_lines, progress = v_progress,
    -- What came back from a dispatch is noted on it, but it stays done.
    status = CASE WHEN v_kind = 'dispatch' THEN status WHEN v_progress >= 100 THEN 'done' ELSE 'open' END,
    version = version + 1, updated_at = now() WHERE id = p_parent;
END $$;

-- The date up to which Accounts is locked.
CREATE OR REPLACE FUNCTION public.fn_fac_locked_until(p_org uuid)
RETURNS date LANGUAGE sql STABLE AS $$
  SELECT NULLIF(config_value->>'locked_until', '')::date FROM public.acc_configurations
  WHERE organization_id = p_org AND category = 'period_lock' AND config_key = 'global' AND is_active LIMIT 1;
$$;

-- The supplier ledger of a job worker. Made the first time a bill is entered.
CREATE OR REPLACE FUNCTION public.fn_fac_job_worker_ledger(p_org uuid, p_id uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_worker public.fac_masters; v_id uuid; v_name text;
BEGIN
  SELECT * INTO v_worker FROM public.fac_masters WHERE id = p_id AND organization_id = p_org AND kind = 'job_worker' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Job worker not found' USING ERRCODE = 'P0002'; END IF;
  IF v_worker.party_ledger_id IS NOT NULL THEN RETURN v_worker.party_ledger_id; END IF;
  SELECT id INTO v_id FROM public.acc_ledgers WHERE organization_id = p_org AND type = 'vendor' AND lower(name) = lower(v_worker.name) LIMIT 1;
  IF v_id IS NULL THEN
    v_name := v_worker.name || CASE WHEN EXISTS (SELECT 1 FROM public.acc_ledgers WHERE organization_id = p_org AND lower(name) = lower(v_worker.name)) THEN ' (job work)' ELSE '' END;
    INSERT INTO public.acc_ledgers (organization_id, name, category, type, gstin, opening_balance_type, current_balance_type)
    VALUES (p_org, v_name, 'liability', 'vendor', NULLIF(v_worker.data->>'gstin', ''), 'CR', 'CR') RETURNING id INTO v_id;
  END IF;
  UPDATE public.fac_masters SET party_ledger_id = v_id WHERE id = p_id;
  RETURN v_id;
END $$;

-- Posts the bill of a paper: a GST bill, a credit note, or the bill of a supplier. The amounts
-- are worked out by the API; Accounts refuses them if they do not balance.
--   p_bill  type, date, due_date, reference_no, narration, seen_version, against_voucher_id, bill (kept as it was printed),
--           entries: dr_cr, amount, and "party": true, or "ledger": [code, name, category, type, balance], and item details
CREATE OR REPLACE FUNCTION public.fn_fac_post_bill(p_org uuid, p_actor uuid, p_id uuid, p_bill jsonb)
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE
  v_doc public.fac_documents; v_type text := p_bill->>'type'; v_date date := (p_bill->>'date')::date; v_party uuid; v_fy text; v_no text; v_ref text;
  v_entries jsonb; v_total numeric; v_against uuid; v_against_no text; v_voucher uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  SELECT * INTO v_doc FROM public.fac_documents WHERE id = p_id AND organization_id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Document not found' USING ERRCODE = 'P0002'; END IF;
  IF v_type IS DISTINCT FROM (CASE v_doc.kind WHEN 'dispatch' THEN 'sales_invoice' WHEN 'sales_return' THEN 'credit_note'
      WHEN 'goods_receipt' THEN 'purchase_invoice' WHEN 'jobwork_in' THEN 'purchase_invoice' END) THEN
    RAISE EXCEPTION 'This paper has no such bill' USING ERRCODE = 'P0001';
  END IF;
  IF v_doc.status = 'cancelled' THEN RAISE EXCEPTION '% is cancelled', v_doc.doc_no USING ERRCODE = 'P0001'; END IF;
  -- A double click finds the bill already made.
  IF EXISTS (SELECT 1 FROM public.acc_vouchers WHERE organization_id = p_org AND NOT is_cancelled
      AND (id = v_doc.voucher_id OR (source_module = 'factory' AND source_entity_id = p_id))) THEN RETURN v_doc; END IF;
  IF v_doc.version IS DISTINCT FROM (p_bill->>'seen_version')::int THEN
    RAISE EXCEPTION 'Someone else changed this. Open it again.' USING ERRCODE = 'P0001';
  END IF;

  v_party := CASE WHEN v_doc.kind = 'jobwork_in' THEN public.fn_fac_job_worker_ledger(p_org, (v_doc.data->>'job_worker_id')::uuid) ELSE v_doc.party_ledger_id END;
  SELECT jsonb_agg((e - 'ledger' - 'party') || jsonb_build_object('ledger_id', CASE WHEN (e->>'party')::boolean THEN v_party
      ELSE public.fn_fac_ledger(p_org, e->'ledger'->>0, e->'ledger'->>1, e->'ledger'->>2, e->'ledger'->>3, e->'ledger'->>4) END) ORDER BY n),
    sum((e->>'amount')::numeric) FILTER (WHERE (e->>'party')::boolean) INTO v_entries, v_total
  FROM jsonb_array_elements(p_bill->'entries') WITH ORDINALITY AS t(e, n);

  v_fy := to_char(v_date - interval '3 months', 'YYYY') || '-' || to_char(v_date + interval '9 months', 'YY');
  v_ref := NULLIF(btrim(p_bill->>'reference_no'), '');
  IF v_type = 'purchase_invoice' AND EXISTS (SELECT 1 FROM public.acc_vouchers WHERE organization_id = p_org AND voucher_type = v_type
      AND party_ledger_id = v_party AND financial_year = v_fy AND lower(reference_no) = lower(v_ref) AND NOT is_cancelled) THEN
    RAISE EXCEPTION 'Bill % of this supplier is already entered', v_ref USING ERRCODE = 'P0001';
  END IF;
  IF v_type = 'credit_note' THEN
    SELECT v.id, v.voucher_no INTO v_against, v_against_no FROM public.acc_vouchers v JOIN public.fac_documents d ON d.voucher_id = v.id
    WHERE d.id = v_doc.parent_id AND d.organization_id = p_org AND NOT v.is_cancelled;
    IF v_against IS NULL OR v_against IS DISTINCT FROM (p_bill->>'against_voucher_id')::uuid THEN
      RAISE EXCEPTION 'The bill of this dispatch has changed. Open it again.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_no := public.fn_acc_next_voucher_no(p_org, v_type, v_fy);
  BEGIN
    v_voucher := (public.fn_acc_post_voucher(jsonb_build_object('organization_id', p_org, 'created_by', p_actor, 'voucher_type', v_type, 'voucher_no', v_no,
      'voucher_date', v_date, 'financial_year', v_fy, 'party_ledger_id', v_party, 'reference_no', COALESCE(v_ref, v_doc.doc_no), 'reference_date', v_date,
      'narration', p_bill->>'narration', 'round_off', COALESCE((p_bill->'bill'->>'round_off')::numeric, 0),
      'metadata', jsonb_build_object('factory_bill', p_bill->'bill'), 'source_module', 'factory', 'source_entity_type', v_doc.kind, 'source_entity_id', p_id,
      'lines', v_entries, 'bill_allocations', jsonb_build_array(jsonb_build_object('party_ledger_id', v_party, 'due_date', p_bill->>'due_date', 'allocated_amount', v_total,
        'ref_type', CASE WHEN v_type = 'credit_note' THEN 'agst_ref' ELSE 'new_ref' END, 'dr_cr', CASE WHEN v_type = 'sales_invoice' THEN 'DR' ELSE 'CR' END,
        'ref_no', CASE v_type WHEN 'credit_note' THEN v_against_no WHEN 'purchase_invoice' THEN v_ref ELSE v_no END))))->>'id')::uuid;
  EXCEPTION WHEN insufficient_privilege THEN
    -- Accounts uses this code for a period that is locked.
    RAISE EXCEPTION '%', SQLERRM USING ERRCODE = 'P0001';
  END;
  UPDATE public.fac_documents SET voucher_id = v_voucher, version = version + 1, updated_at = now() WHERE id = p_id RETURNING * INTO v_doc;
  RETURN v_doc;
END $$;

-- Takes a bill back. Its number stays used, and Accounts keeps it as cancelled.
CREATE OR REPLACE FUNCTION public.fn_fac_cancel_bill(p_org uuid, p_actor uuid, p_id uuid, p_reason text)
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE v_doc public.fac_documents; v_bill public.acc_vouchers; v_locked date := public.fn_fac_locked_until(p_org); v_by text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  SELECT * INTO v_doc FROM public.fac_documents WHERE id = p_id AND organization_id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Document not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO v_bill FROM public.acc_vouchers WHERE id = v_doc.voucher_id AND organization_id = p_org AND NOT is_cancelled
    AND source_module = 'factory' AND voucher_type IN ('sales_invoice', 'credit_note', 'purchase_invoice') FOR UPDATE;
  IF NOT FOUND THEN RETURN v_doc; END IF;
  IF v_bill.voucher_date <= v_locked THEN
    RAISE EXCEPTION 'Accounts is locked up to %', to_char(v_locked, 'DD Mon YYYY') USING ERRCODE = 'P0001';
  END IF;
  SELECT v.voucher_no INTO v_by FROM public.acc_bill_allocations a JOIN public.acc_vouchers v ON v.id = a.voucher_id
  WHERE a.organization_id = p_org AND a.party_ledger_id = v_bill.party_ledger_id AND a.ref_type = 'agst_ref' AND v.id <> v_bill.id AND NOT v.is_cancelled
    AND v_bill.voucher_type <> 'credit_note'
    AND a.ref_no = CASE v_bill.voucher_type WHEN 'purchase_invoice' THEN v_bill.reference_no ELSE v_bill.voucher_no END LIMIT 1;
  IF v_by IS NOT NULL THEN RAISE EXCEPTION '% was made against this bill. Cancel that first.', v_by USING ERRCODE = 'P0001'; END IF;
  PERFORM public.fn_acc_cancel_voucher(p_org, v_bill.id, p_actor, p_reason);
  UPDATE public.fac_documents SET version = version + 1, updated_at = now() WHERE id = p_id RETURNING * INTO v_doc;
  RETURN v_doc;
END $$;

-- What a bill needs to know about a supplier or customer. What is left empty is cleared.
CREATE OR REPLACE FUNCTION public.fn_fac_save_party(p_org uuid, p_id uuid, p_type text, p_row jsonb)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_row public.acc_ledgers;
BEGIN
  UPDATE public.acc_ledgers SET gstin = NULLIF(p_row->>'gstin', ''), state_code = NULLIF(p_row->>'state_code', ''),
    metadata = COALESCE(metadata, '{}') || jsonb_build_object('address', p_row->>'address', 'phone', p_row->>'phone'), updated_at = now()
  WHERE id = p_id AND organization_id = p_org AND type = p_type RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not found' USING ERRCODE = 'P0002'; END IF;
  RETURN jsonb_strip_nulls(jsonb_build_object('id', v_row.id, 'name', v_row.name, 'gstin', v_row.gstin, 'state_code', v_row.state_code,
    'address', NULLIF(v_row.metadata->>'address', ''), 'phone', NULLIF(v_row.metadata->>'phone', '')));
END $$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

-- As in 110, with what a bill needs about each supplier and customer.
CREATE OR REPLACE FUNCTION public.fn_fac_setup(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH names AS (
    SELECT kind, jsonb_agg(jsonb_build_object('id', id, 'code', code, 'name', name)
      ORDER BY CASE WHEN kind IN ('worker', 'job_worker') THEN name END, created_at, code) AS list
    FROM public.fac_masters WHERE organization_id = p_org AND kind IN ('place', 'stage', 'worker', 'job_worker') AND is_active GROUP BY kind
  ), parties AS (
    SELECT type, jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 'name', name, 'gstin', gstin, 'state_code', state_code,
      'address', metadata->>'address', 'phone', metadata->>'phone')) ORDER BY name) AS list
    FROM public.acc_ledgers WHERE organization_id = p_org AND is_active AND (type = 'vendor' OR (type = 'customer' AND category = 'asset')) GROUP BY type
  )
  SELECT jsonb_build_object(
    'settings', (SELECT jsonb_build_object('id', id, 'version', version, 'data', data)
                 FROM public.fac_masters WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory'),
    'places', COALESCE((SELECT list FROM names WHERE kind = 'place'), '[]'),
    'stages', COALESCE((SELECT list FROM names WHERE kind = 'stage'), '[]'),
    'workers', COALESCE((SELECT list FROM names WHERE kind = 'worker'), '[]'),
    'job_workers', COALESCE((SELECT list FROM names WHERE kind = 'job_worker'), '[]'),
    -- Logins a worker can be linked to. The API sends them only to people who see wages.
    'employees', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY name), '[]')
                  FROM public.users WHERE organization_id = p_org AND status::text = 'active' AND role::text NOT IN ('organization', 'administrator')),
    'suppliers', COALESCE((SELECT list FROM parties WHERE type = 'vendor'), '[]'),
    'customers', COALESCE((SELECT list FROM parties WHERE type = 'customer'), '[]'));
$$;

-- What lies in one store: materials by lot, or products by size.
DROP FUNCTION IF EXISTS public.fn_fac_place_stock(uuid, uuid);
CREATE OR REPLACE FUNCTION public.fn_fac_place_stock(p_org uuid, p_place uuid, p_kind text DEFAULT 'material')
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(jsonb_agg(to_jsonb(x) - 'first_in' ORDER BY x.name, x.first_in, x.lot, x.size), '[]') FROM (
    SELECT m.id AS item_id, m.code, m.name, m.unit, s.size, CASE WHEN p_kind = 'material' THEN s.lot ELSE '' END AS lot,
      sum(s.qty) AS qty, min(s.first_in) AS first_in, max(y.data->>'sizes') AS sizes
    FROM public.fac_stock s JOIN public.fac_masters m ON m.id = s.item_id LEFT JOIN public.fac_masters y ON y.id = m.parent_id
    WHERE s.organization_id = p_org AND s.place_id = p_place AND s.qty > 0 AND m.kind = p_kind
    GROUP BY m.id, s.size, CASE WHEN p_kind = 'material' THEN s.lot ELSE '' END) x;
$$;

-- As in 110, with the bill of each paper and a filter for the ones without.
CREATE OR REPLACE FUNCTION public.fn_fac_document_list(
  p_org uuid, p_kind text, p_search text, p_status text, p_party uuid, p_limit integer, p_offset integer
) RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH docs AS (
    SELECT d.id, d.kind, d.doc_no, d.doc_date, d.due_date, d.status, d.progress, d.party_ledger_id, l.name AS party,
      jsonb_array_length(d.lines) AS line_count, d.total_qty, d.total_amount,
      -- The recipe and the material used are long, and only their own page shows them.
      d.data - 'recipe' - 'materials' AS data, d.version, d.created_at,
      d.status = 'open' AND d.due_date < CURRENT_DATE AS is_late,
      v.voucher_no, v.total_amount AS billed,
      d.status = 'done' AND v.id IS NULL AND d.total_amount > 0 AND d.kind IN ('dispatch', 'sales_return', 'goods_receipt', 'jobwork_in') AS is_unbilled
    FROM public.fac_documents d LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
    LEFT JOIN public.acc_vouchers v ON v.id = d.voucher_id AND NOT v.is_cancelled
    WHERE d.organization_id = p_org AND d.kind = p_kind AND (p_party IS NULL OR d.party_ledger_id = p_party)
      AND (p_search IS NULL OR d.doc_no ILIKE '%' || p_search || '%' OR l.name ILIKE '%' || p_search || '%' OR v.voucher_no ILIKE '%' || p_search || '%'
        OR EXISTS (SELECT 1 FROM unnest(ARRAY['bill_no', 'issued_to', 'customer_po', 'articles', 'order_no', 'worker', 'stage', 'job_worker', 'sent_no', 'vehicle_no']) k
                   WHERE d.data->>k ILIKE '%' || p_search || '%'))
  ), matching AS (
    SELECT * FROM docs WHERE CASE WHEN p_status = 'late' THEN is_late WHEN p_status = 'unbilled' THEN is_unbilled WHEN p_status IS NULL THEN true ELSE status = p_status END
  )
  SELECT jsonb_build_object(
    'data', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.doc_date DESC, x.created_at DESC, x.id), '[]')
      FROM (SELECT * FROM matching ORDER BY doc_date DESC, created_at DESC, id LIMIT p_limit OFFSET p_offset) x),
    'total', (SELECT count(*) FROM matching),
    'counts', (SELECT jsonb_build_object('all', count(*), 'open', count(*) FILTER (WHERE status = 'open'),
      'late', count(*) FILTER (WHERE is_late), 'unbilled', count(*) FILTER (WHERE is_unbilled), 'done', count(*) FILTER (WHERE status = 'done'),
      'cancelled', count(*) FILTER (WHERE status = 'cancelled')) FROM docs));
$$;

-- A bill as it was made. Read from the voucher, so one that Accounts cancelled is gone here too.
CREATE OR REPLACE FUNCTION public.fn_fac_bill(p_org uuid, p_voucher uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(metadata->'factory_bill', '{}') || jsonb_build_object('voucher_id', id, 'no', voucher_no, 'type', voucher_type, 'date', voucher_date,
    'reference_no', reference_no, 'total', COALESCE((metadata->'factory_bill'->>'total')::numeric, total_amount))
  FROM public.acc_vouchers WHERE id = p_voucher AND organization_id = p_org AND NOT is_cancelled;
$$;

-- One paper, with its bill and what is needed to make one.
CREATE OR REPLACE FUNCTION public.fn_fac_document_page(p_org uuid, p_kind text, p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT public.fn_fac_document_get(p_org, p_kind, p_id) || CASE WHEN p_kind NOT IN ('dispatch', 'sales_return', 'goods_receipt', 'jobwork_in') THEN '{}' ELSE
    jsonb_build_object('bill', public.fn_fac_bill(p_org, d.voucher_id),
      'party_details', CASE WHEN p_kind = 'jobwork_in'
        THEN (SELECT jsonb_build_object('id', id, 'name', name, 'gstin', data->>'gstin', 'address', data->>'address') FROM public.fac_masters WHERE organization_id = p_org AND id::text = d.data->>'job_worker_id')
        ELSE (SELECT jsonb_build_object('id', id, 'name', name, 'gstin', gstin, 'state_code', state_code, 'address', metadata->>'address', 'phone', metadata->>'phone')
              FROM public.acc_ledgers WHERE organization_id = p_org AND id = d.party_ledger_id) END,
      'gst_rates', (SELECT COALESCE(jsonb_object_agg(m.id, COALESCE(m.data->'gst_rate', y.data->'gst_rate')) FILTER (WHERE COALESCE(m.data->'gst_rate', y.data->'gst_rate') IS NOT NULL), '{}')
        FROM public.fac_masters m LEFT JOIN public.fac_masters y ON y.id = m.parent_id
        WHERE m.organization_id = p_org AND m.id IN (SELECT (x->>'item_id')::uuid FROM jsonb_array_elements(d.lines) x)))
    -- What goods cost is not for everybody who sends or bills them. It is in the cost report.
    || CASE WHEN p_kind IN ('dispatch', 'sales_return') THEN '{"movements":[]}'::jsonb ELSE '{}' END
    || CASE WHEN p_kind = 'sales_return' THEN jsonb_build_object('against', (SELECT public.fn_fac_bill(p_org, p.voucher_id) FROM public.fac_documents p WHERE p.id = d.parent_id AND p.organization_id = p_org)) ELSE '{}' END END
  FROM public.fac_documents d WHERE d.id = p_id AND d.organization_id = p_org AND d.kind = p_kind;
$$;

-- The dashboard, with what has to be sent and billed.
CREATE OR REPLACE FUNCTION public.fn_fac_dashboard(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH sales AS (SELECT public.fn_fac_document_list(p_org, 'sales_order', NULL, 'open', NULL, 500, 0) AS r)
  SELECT public.fn_fac_board(p_org) || jsonb_build_object(
    'sales', (SELECT r->'counts' FROM sales),
    -- Without prices: buyers see the dashboard too, and they do not see what customers pay.
    'open_sales', (SELECT COALESCE(jsonb_agg(o - 'total_amount' - 'billed' ORDER BY o->>'due_date' NULLS LAST), '[]') FROM (
      SELECT o FROM sales, jsonb_array_elements(r->'data') o ORDER BY o->>'due_date' NULLS LAST LIMIT 8) x),
    'to_bill', (SELECT (public.fn_fac_document_list(p_org, 'dispatch', NULL, 'unbilled', NULL, 1, 0)->>'total')::int));
$$;

-- The browser must not call these directly, only the API.
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_fac\_%' LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

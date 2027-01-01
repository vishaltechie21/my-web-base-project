-- 152_factory_documents.sql
-- Factory: stock moves, documents and masters

BEGIN;

SET LOCAL check_function_bodies = off;

-- Applies one movement to the ledger and to the balance. Returns its value.
CREATE OR REPLACE FUNCTION public.fn_fac_move(
  p_org uuid, p_document uuid, p_date date, p_move jsonb, p_value numeric, p_reverses bigint DEFAULT NULL
) RETURNS numeric LANGUAGE plpgsql AS $$
DECLARE
  v_item uuid := (p_move->>'item_id')::uuid;
  v_place uuid := (p_move->>'place_id')::uuid;
  v_size text := COALESCE(p_move->>'size', '');
  v_lot text := COALESCE(p_move->>'lot', '');
  v_qty numeric := (p_move->>'qty')::numeric;
  v_have public.fac_stock%ROWTYPE;
  v_value numeric := COALESCE(p_value, 0);
BEGIN
  IF v_qty < 0 THEN
    SELECT * INTO v_have FROM public.fac_stock
    WHERE organization_id = p_org AND item_id = v_item AND size = v_size AND lot = v_lot AND place_id = v_place
    FOR UPDATE;
    IF NOT FOUND OR v_have.qty < -v_qty THEN
      RAISE EXCEPTION 'Not enough stock of %: have %, need %',
        (SELECT name FROM public.fac_masters WHERE id = v_item AND organization_id = p_org),
        trim_scale(COALESCE(v_have.qty, 0)), trim_scale(-v_qty) USING ERRCODE = 'P0001';
    END IF;
    -- Average cost, or the exact original value when undoing. Emptying a row takes all of it.
    v_value := CASE
      WHEN v_have.qty = -v_qty THEN v_have.value
      WHEN p_value IS NOT NULL THEN LEAST(-p_value, v_have.value)
      ELSE round(v_have.value * -v_qty / v_have.qty, 2) END;
    UPDATE public.fac_stock SET qty = qty + v_qty, value = value - v_value
    WHERE organization_id = p_org AND item_id = v_item AND size = v_size AND lot = v_lot AND place_id = v_place;
    v_value := -v_value;
  ELSE
    INSERT INTO public.fac_stock AS s (organization_id, item_id, size, lot, place_id, qty, value, first_in, expires_on)
    VALUES (p_org, v_item, v_size, v_lot, v_place, v_qty, v_value, p_date, (p_move->>'expires_on')::date)
    ON CONFLICT (organization_id, item_id, size, lot, place_id) DO UPDATE
      SET qty = s.qty + EXCLUDED.qty, value = s.value + EXCLUDED.value,
          first_in = CASE WHEN s.qty = 0 THEN EXCLUDED.first_in ELSE s.first_in END,
          expires_on = COALESCE(EXCLUDED.expires_on, s.expires_on);
  END IF;

  INSERT INTO public.fac_movements (organization_id, document_id, moved_on, item_id, size, lot, place_id,
    qty, value, worker_id, pay_amount, reason, reverses_id)
  VALUES (p_org, p_document, p_date, v_item, v_size, v_lot, v_place, v_qty, v_value,
    (p_move->>'worker_id')::uuid, COALESCE((p_move->>'pay_amount')::numeric, 0), p_move->>'reason', p_reverses);
  RETURN v_value;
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

-- 112: sending goods to customers. A dispatch takes finished products out of stock, a
-- return brings them back at the cost they left with, and bills and credit notes go
-- through the voucher functions of Accounts (099). No new tables. Run after 111.
-- Safe to run more than once.

-- Writing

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

-- Saves a document and all its effects, or nothing.
CREATE OR REPLACE FUNCTION public.fn_fac_post_document(p_org uuid, p_actor uuid, p_doc jsonb, p_moves jsonb DEFAULT '[]')
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE
  v_doc public.fac_documents; v_date date := COALESCE((p_doc->>'doc_date')::date, CURRENT_DATE);
  v_fy text; v_next bigint; v_move jsonb; v_closed date;
  v_pool jsonb := '{}'; v_left jsonb := '{}'; v_group text; v_value numeric; v_qty numeric;
BEGIN
  -- One posting at a time per factory: no deadlocks and no overselling.
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));

  -- A double click or an offline retry returns the first result.
  SELECT * INTO v_doc FROM public.fac_documents
  WHERE organization_id = p_org AND request_key = (p_doc->>'request_key')::uuid;
  IF FOUND THEN RETURN v_doc; END IF;

  SELECT (data->>'wages_closed_until')::date INTO v_closed FROM public.fac_masters
  WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory';
  IF v_date <= v_closed AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_moves) m WHERE COALESCE((m->>'pay_amount')::numeric, 0) <> 0) THEN
    RAISE EXCEPTION 'Wages are closed up to %', v_closed USING ERRCODE = 'P0001';
  END IF;

  v_fy := to_char(v_date - interval '3 months', 'YYYY') || '-' || to_char(v_date + interval '9 months', 'YY');
  INSERT INTO public.acc_counters AS c (organization_id, voucher_type, financial_year, last_value)
  VALUES (p_org, 'fac_' || (p_doc->>'kind'), v_fy, 1)
  ON CONFLICT (organization_id, voucher_type, financial_year)
  DO UPDATE SET last_value = c.last_value + 1, updated_at = now() RETURNING last_value INTO v_next;

  INSERT INTO public.fac_documents (organization_id, kind, doc_no, doc_date, due_date, status, party_ledger_id,
    parent_id, total_qty, total_amount, lines, data, request_key, created_by)
  VALUES (p_org, p_doc->>'kind', (p_doc->>'prefix') || '-' || v_fy || '-' || lpad(v_next::text, 5, '0'),
    v_date, (p_doc->>'due_date')::date, COALESCE(p_doc->>'status', 'open'), (p_doc->>'party_ledger_id')::uuid,
    (p_doc->>'parent_id')::uuid, COALESCE((p_doc->>'total_qty')::numeric, 0), COALESCE((p_doc->>'total_amount')::numeric, 0),
    COALESCE(p_doc->'lines', '[]'), COALESCE(p_doc->'data', '{}') || jsonb_build_object('finishes', COALESCE(p_doc->'finishes', '[]')),
    (p_doc->>'request_key')::uuid, p_actor)
  RETURNING * INTO v_doc;

  p_moves := public.fn_fac_resolve_moves(p_org, p_moves);

  -- Outgoing first. Its cost, plus wages and extra charges, collects in the group's pool.
  FOR v_move IN SELECT m FROM jsonb_array_elements(p_moves) m ORDER BY (m->>'qty')::numeric > 0 LOOP
    v_group := COALESCE(v_move->>'group', '1');
    IF (v_move->>'qty')::numeric < 0 THEN
      v_value := -public.fn_fac_move(p_org, v_doc.id, v_date, v_move, NULL);
    ELSE v_value := 0; END IF;
    v_value := v_value + COALESCE((v_move->>'pay_amount')::numeric, 0) + COALESCE((v_move->>'extra_cost')::numeric, 0);
    v_pool := v_pool || jsonb_build_object(v_group, COALESCE((v_pool->>v_group)::numeric, 0) + v_value);
    IF (v_move->>'qty')::numeric > 0 AND COALESCE((v_move->>'absorb')::boolean, false) THEN
      v_left := v_left || jsonb_build_object(v_group, COALESCE((v_left->>v_group)::numeric, 0) + (v_move->>'qty')::numeric);
    END IF;
  END LOOP;

  -- Incoming: a bought item has its own price; a made item shares its group's pool.
  FOR v_move IN SELECT m FROM jsonb_array_elements(p_moves) m WHERE (m->>'qty')::numeric > 0 LOOP
    v_group := COALESCE(v_move->>'group', '1'); v_qty := (v_move->>'qty')::numeric;
    IF COALESCE((v_move->>'absorb')::boolean, false) THEN
      v_value := round((v_pool->>v_group)::numeric * v_qty / (v_left->>v_group)::numeric, 2);
      v_pool := v_pool || jsonb_build_object(v_group, (v_pool->>v_group)::numeric - v_value);
      v_left := v_left || jsonb_build_object(v_group, (v_left->>v_group)::numeric - v_qty);
    ELSE v_value := round(v_qty * COALESCE((v_move->>'unit_cost')::numeric, 0), 2); END IF;
    PERFORM public.fn_fac_move(p_org, v_doc.id, v_date, v_move, v_value);
  END LOOP;

  IF v_doc.parent_id IS NOT NULL AND jsonb_array_length(v_doc.data->'finishes') > 0 THEN
    PERFORM public.fn_fac_progress(p_org, v_doc.parent_id, v_doc.data->'finishes', 1, COALESCE((p_doc->>'tolerance')::numeric, 0));
  END IF;

  INSERT INTO public.acc_audit_logs (organization_id, entity_type, entity_id, version_no, action, snapshot_data, performed_by, tamper_hash)
  VALUES (p_org, 'fac_' || v_doc.kind, v_doc.id, 1, 'created', to_jsonb(v_doc) || jsonb_build_object('moves', p_moves), p_actor,
    encode(digest(v_doc::text || p_moves::text, 'sha256'), 'hex'));
  RETURN v_doc;
END $$;

-- Cancels by writing the opposite rows. Nothing is ever deleted. `fn_fac_undo_wages` is in 111.
CREATE OR REPLACE FUNCTION public.fn_fac_cancel_document(p_org uuid, p_actor uuid, p_id uuid, p_reason text)
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE v_doc public.fac_documents; m public.fac_movements; v_closed date;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  SELECT * INTO v_doc FROM public.fac_documents WHERE id = p_id AND organization_id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Document not found' USING ERRCODE = 'P0002'; END IF;
  IF v_doc.status = 'cancelled' THEN RETURN v_doc; END IF;
  IF EXISTS (SELECT 1 FROM public.fac_documents WHERE parent_id = p_id AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'Cancel the entries made from this document first' USING ERRCODE = 'P0001';
  END IF;
  -- What a wage sheet did to salaries and Accounts was done with it, so it is undone with it.
  IF v_doc.kind = 'wage_sheet' THEN PERFORM public.fn_fac_undo_wages(p_org, p_actor, p_id, p_reason);
  ELSIF EXISTS (SELECT 1 FROM public.acc_vouchers WHERE organization_id = p_org AND status <> 'cancelled'
             AND (id = v_doc.voucher_id OR (source_module = 'factory' AND source_entity_id = p_id))) THEN
    RAISE EXCEPTION 'Cancel its invoice in Accounts first' USING ERRCODE = 'P0001';
  END IF;
  SELECT (data->>'wages_closed_until')::date INTO v_closed FROM public.fac_masters
  WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory';
  IF v_doc.doc_date <= v_closed AND EXISTS (SELECT 1 FROM public.fac_movements WHERE document_id = p_id AND pay_amount <> 0) THEN
    RAISE EXCEPTION 'Wages are closed up to %', v_closed USING ERRCODE = 'P0001';
  END IF;

  FOR m IN SELECT * FROM public.fac_movements WHERE document_id = p_id AND reverses_id IS NULL ORDER BY qty DESC LOOP
    PERFORM public.fn_fac_move(p_org, p_id, v_doc.doc_date,
      jsonb_build_object('item_id', m.item_id, 'size', m.size, 'lot', m.lot, 'place_id', m.place_id, 'qty', -m.qty,
        'worker_id', m.worker_id, 'pay_amount', -m.pay_amount, 'reason', p_reason), -m.value, m.id);
  END LOOP;
  IF v_doc.parent_id IS NOT NULL AND jsonb_array_length(COALESCE(v_doc.data->'finishes', '[]')) > 0 THEN
    PERFORM public.fn_fac_progress(p_org, v_doc.parent_id, v_doc.data->'finishes', -1, 0);
  END IF;
  IF jsonb_array_length(COALESCE(v_doc.data->'order_finishes', '[]')) > 0 THEN
    PERFORM public.fn_fac_progress(p_org, (SELECT parent_id FROM public.fac_documents WHERE id = v_doc.parent_id), v_doc.data->'order_finishes', -1, 0);
  END IF;
  UPDATE public.fac_documents SET status = 'cancelled', version = version + 1, updated_at = now(),
    data = data || jsonb_build_object('cancel_reason', p_reason) WHERE id = p_id RETURNING * INTO v_doc;
  INSERT INTO public.acc_audit_logs (organization_id, entity_type, entity_id, version_no, action, snapshot_data, performed_by, tamper_hash)
  VALUES (p_org, 'fac_' || v_doc.kind, p_id, (SELECT max(version_no) + 1 FROM public.acc_audit_logs WHERE entity_id = p_id),
    'cancelled', to_jsonb(v_doc), p_actor, encode(digest(v_doc::text, 'sha256'), 'hex'));
  RETURN v_doc;
END $$;

-- Changes details that do not touch stock, and closes or reopens an order by hand.
CREATE OR REPLACE FUNCTION public.fn_fac_update_document(p_org uuid, p_actor uuid, p_id uuid, p_version integer, p_patch jsonb)
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE v_doc public.fac_documents;
BEGIN
  SELECT * INTO v_doc FROM public.fac_documents WHERE id = p_id AND organization_id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Document not found' USING ERRCODE = 'P0002'; END IF;
  IF v_doc.version <> p_version THEN RAISE EXCEPTION 'Someone else changed this. Open it again.' USING ERRCODE = 'P0001'; END IF;
  IF v_doc.status = 'cancelled' THEN RAISE EXCEPTION 'A cancelled document cannot be changed' USING ERRCODE = 'P0001'; END IF;
  IF p_patch->>'status' = 'open' AND v_doc.progress >= 100 THEN
    RAISE EXCEPTION 'Everything on this order has already come in' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.fac_documents SET
    due_date = CASE WHEN p_patch ? 'due_date' THEN (p_patch->>'due_date')::date ELSE due_date END,
    status = COALESCE(p_patch->>'status', status),
    data = data || COALESCE(p_patch->'data', '{}'),
    version = version + 1, updated_at = now()
  WHERE id = p_id RETURNING * INTO v_doc;
  INSERT INTO public.acc_audit_logs (organization_id, entity_type, entity_id, version_no, action, snapshot_data, performed_by, tamper_hash)
  VALUES (p_org, 'fac_' || v_doc.kind, p_id, (SELECT COALESCE(max(version_no), 0) + 1 FROM public.acc_audit_logs WHERE entity_id = p_id),
    'updated', to_jsonb(v_doc), p_actor, encode(digest(v_doc::text, 'sha256'), 'hex'));
  RETURN v_doc;
END $$;

-- 111: wages. A wage sheet closes a period: it adds up the piece work already entered,
-- takes daily wages, extras and advances, and pays each worker once. No new tables.
-- Uses the salary tables of 096 and the voucher functions of 099. Run after 110.
-- Safe to run more than once.

-- As in 107, and a worker can be linked to the login of an employee.
CREATE OR REPLACE FUNCTION public.fn_fac_save_master(
  p_org uuid, p_kind text, p_row jsonb, p_prefix text DEFAULT 'M', p_id uuid DEFAULT NULL, p_version integer DEFAULT NULL
) RETURNS public.fac_masters LANGUAGE plpgsql AS $$
DECLARE v_old public.fac_masters; v_new public.fac_masters; v_code text := NULLIF(btrim(p_row->>'code'), ''); v_next bigint;
BEGIN
  IF p_id IS NOT NULL THEN
    SELECT * INTO v_old FROM public.fac_masters WHERE id = p_id AND organization_id = p_org AND kind = p_kind FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Record not found' USING ERRCODE = 'P0002'; END IF;
    IF v_old.version IS DISTINCT FROM p_version THEN
      RAISE EXCEPTION 'Someone else changed this. Open it again.' USING ERRCODE = 'P0001';
    END IF;
    IF p_row ? 'unit' AND p_row->>'unit' IS DISTINCT FROM v_old.unit
       AND EXISTS (SELECT 1 FROM public.fac_movements WHERE organization_id = p_org AND item_id = p_id) THEN
      RAISE EXCEPTION 'The unit cannot change after stock has moved' USING ERRCODE = 'P0001';
    END IF;
    IF (p_row->>'is_active')::boolean IS FALSE
       AND EXISTS (SELECT 1 FROM public.fac_stock WHERE organization_id = p_org AND qty > 0 AND p_id IN (item_id, place_id)) THEN
      RAISE EXCEPTION '% still has stock', v_old.name USING ERRCODE = 'P0001';
    END IF;
  ELSIF v_code IS NULL THEN
    LOOP
      INSERT INTO public.acc_counters AS c (organization_id, voucher_type, financial_year, last_value)
      VALUES (p_org, 'fac_' || p_kind, 'code', 1)
      ON CONFLICT (organization_id, voucher_type, financial_year)
      DO UPDATE SET last_value = c.last_value + 1, updated_at = now() RETURNING last_value INTO v_next;
      v_code := p_prefix || '-' || lpad(v_next::text, GREATEST(4, length(v_next::text)), '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.fac_masters WHERE organization_id = p_org AND kind = p_kind AND code = v_code);
    END LOOP;
  END IF;

  IF p_row->>'user_id' IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = (p_row->>'user_id')::uuid AND organization_id = p_org) THEN
      RAISE EXCEPTION 'Choose an employee of this company' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.fac_masters WHERE organization_id = p_org AND user_id = (p_row->>'user_id')::uuid AND id IS DISTINCT FROM p_id) THEN
      RAISE EXCEPTION 'This employee is already linked to %', (SELECT name FROM public.fac_masters
        WHERE organization_id = p_org AND user_id = (p_row->>'user_id')::uuid AND id IS DISTINCT FROM p_id LIMIT 1) USING ERRCODE = 'P0001';
    END IF;
  END IF;

  BEGIN
    IF p_id IS NULL THEN
      INSERT INTO public.fac_masters (organization_id, kind, code, name, unit, reorder_level, user_id, data)
      VALUES (p_org, p_kind, v_code, btrim(p_row->>'name'), p_row->>'unit', COALESCE((p_row->>'reorder_level')::numeric, 0),
        (p_row->>'user_id')::uuid, jsonb_strip_nulls(COALESCE(p_row->'data', '{}'))) RETURNING * INTO v_new;
    ELSE
      UPDATE public.fac_masters SET
        code = COALESCE(v_code, code), name = COALESCE(NULLIF(btrim(p_row->>'name'), ''), name),
        unit = CASE WHEN p_row ? 'unit' THEN p_row->>'unit' ELSE unit END,
        user_id = CASE WHEN p_row ? 'user_id' THEN (p_row->>'user_id')::uuid ELSE user_id END,
        reorder_level = COALESCE((p_row->>'reorder_level')::numeric, reorder_level),
        data = jsonb_strip_nulls(data || COALESCE(p_row->'data', '{}')), is_active = COALESCE((p_row->>'is_active')::boolean, is_active),
        version = version + 1, updated_at = now()
      WHERE id = p_id RETURNING * INTO v_new;
    END IF;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'The code % is already used', v_code USING ERRCODE = 'P0001';
  END;
  RETURN v_new;
END $$;

-- Adds a whole Excel sheet of materials with their opening stock, or nothing.
-- A row that matches an existing code (or name, when it has no code) updates that
-- material and leaves its stock alone, so loading the same file twice is harmless.
CREATE OR REPLACE FUNCTION public.fn_fac_import_materials(
  p_org uuid, p_actor uuid, p_rows jsonb, p_place uuid, p_doc jsonb, p_prefix text
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_row jsonb; v_old public.fac_masters; v_new public.fac_masters; v_doc public.fac_documents;
  v_lines jsonb := '[]'; v_moves jsonb := '[]'; v_created int := 0; v_updated int := 0; v_qty numeric;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  FOR v_row IN SELECT r FROM jsonb_array_elements(p_rows) r LOOP
    v_old := NULL;
    SELECT * INTO v_old FROM public.fac_masters
    WHERE organization_id = p_org AND kind = 'material' AND CASE
      WHEN NULLIF(v_row->>'code', '') IS NOT NULL THEN code = v_row->>'code'
      ELSE lower(name) = lower(btrim(v_row->>'name')) END
    ORDER BY is_active DESC, created_at LIMIT 1;

    IF v_old.id IS NOT NULL THEN
      PERFORM public.fn_fac_save_master(p_org, 'material',
        v_row || jsonb_build_object('is_active', true),
        p_prefix, v_old.id, v_old.version);
      v_updated := v_updated + 1;
      CONTINUE;
    END IF;

    IF NULLIF(v_row->>'unit', '') IS NULL THEN
      RAISE EXCEPTION '% is new, so it needs a unit', v_row->>'name' USING ERRCODE = 'P0001';
    END IF;
    v_new := public.fn_fac_save_master(p_org, 'material', v_row, p_prefix);
    v_created := v_created + 1;
    v_qty := COALESCE((v_row->>'opening_qty')::numeric, 0);
    CONTINUE WHEN v_qty <= 0;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('line', jsonb_array_length(v_lines) + 1,
      'item_id', v_new.id, 'qty', v_qty, 'rate', COALESCE((v_row->>'opening_rate')::numeric, 0)));
    v_moves := v_moves || jsonb_build_array(jsonb_build_object('item_id', v_new.id, 'place_id', p_place, 'qty', v_qty,
      'unit_cost', COALESCE((v_row->>'opening_rate')::numeric, 0), 'reason', 'Opening stock'));
  END LOOP;

  IF jsonb_array_length(v_moves) > 0 THEN
    v_doc := public.fn_fac_post_document(p_org, p_actor, p_doc || jsonb_build_object('lines', v_lines,
      'total_qty', (SELECT sum((l->>'qty')::numeric) FROM jsonb_array_elements(v_lines) l),
      'total_amount', (SELECT round(sum((l->>'qty')::numeric * (l->>'rate')::numeric), 2) FROM jsonb_array_elements(v_lines) l)), v_moves);
  END IF;
  RETURN jsonb_build_object('created', v_created, 'updated', v_updated, 'document_id', v_doc.id);
END $$;

-- Only the server may call these functions
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_fac\_%' LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

COMMIT;

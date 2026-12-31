-- 110: job work. Material and half-made pieces go to a job worker on a challan, and
-- come back on a receipt. A job worker is a place, so what lies with one is stock there.
-- No new tables. Run after 109 and before 111. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

-- Turns what a person enters into exact movements, using the stock as it is right now:
--   "set_qty"      a counted quantity becomes the difference from the balance
--   "any_lot"      an outgoing quantity is taken from the oldest lots first
--   "to_place_id"  it arrives there with the same lot and cost, plus "unit_charge" for each

CREATE OR REPLACE FUNCTION public.fn_fac_resolve_moves(p_org uuid, p_moves jsonb)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_out jsonb := '[]'; v_move jsonb; v_row public.fac_stock; v_have public.fac_stock;
  v_left numeric; v_take numeric; v_cost numeric; v_sent jsonb := '[]'; n bigint;
BEGIN
  FOR v_move IN SELECT m FROM jsonb_array_elements(p_moves) m LOOP
    IF v_move ? 'set_qty' THEN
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

-- As in 109, with the words for a challan.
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
    RAISE EXCEPTION 'Line % would be more than %', v_over, CASE v_kind WHEN 'jobwork_out' THEN 'was sent' ELSE 'ordered' END USING ERRCODE = 'P0001';
  END IF;

  -- Cut off, not rounded: 2,999 of 3,000 must not close the order.
  SELECT trunc(CASE WHEN v_kind = 'work_order'
      THEN sum(LEAST((l->>'done')::numeric, (l->>'qty')::numeric)) / sum((l->>'qty')::numeric)
      ELSE avg(LEAST((l->>'done')::numeric / (l->>'qty')::numeric, 1)) END * 100, 1) INTO v_progress
  FROM jsonb_array_elements(v_lines) l;
  UPDATE public.fac_documents SET lines = v_lines, progress = v_progress,
    status = CASE WHEN v_progress >= 100 THEN 'done' ELSE 'open' END,
    version = version + 1, updated_at = now() WHERE id = p_parent;
END $$;

-- Every paper that moves the pieces or the material of a work order.
CREATE OR REPLACE FUNCTION public.fn_fac_work_order_papers(p_org uuid, p_id uuid)
RETURNS SETOF public.fac_documents LANGUAGE sql STABLE AS $$
  SELECT * FROM public.fac_documents WHERE organization_id = p_org AND parent_id = p_id AND kind IN ('production', 'jobwork_out')
  UNION ALL
  SELECT r.* FROM public.fac_documents c JOIN public.fac_documents r ON r.parent_id = c.id AND r.kind = 'jobwork_in'
  WHERE c.organization_id = p_org AND c.parent_id = p_id AND c.kind = 'jobwork_out';
$$;

-- What job workers still have to bring back for a work order, by challan and size.
-- "makes" is a first stage done outside: those pieces do not exist until they come.
CREATE OR REPLACE FUNCTION public.fn_fac_work_order_away(p_org uuid, p_id uuid)
RETURNS TABLE (document_id uuid, doc_no text, job_worker text, stage_id text, stage text, makes boolean, size text, qty numeric)
LANGUAGE sql STABLE AS $$
  SELECT c.id, c.doc_no, c.data->>'job_worker', c.data->>'stage_id', c.data->>'stage', COALESCE((c.data->>'makes')::boolean, false),
    COALESCE(l->>'size', ''), (l->>'qty')::numeric - COALESCE((l->>'done')::numeric, 0)
  FROM public.fac_documents c, jsonb_array_elements(c.lines) l
  WHERE c.organization_id = p_org AND c.parent_id = p_id AND c.kind = 'jobwork_out' AND c.status = 'open'
    AND l->>'item_id' = c.data->>'article_id' AND (l->>'qty')::numeric > COALESCE((l->>'done')::numeric, 0);
$$;

-- Saves the work done at one stage, in the factory or by a job worker. Never lets more be
-- started than was ordered; a rejected piece may be started again, because it no longer counts.
CREATE OR REPLACE FUNCTION public.fn_fac_post_production(p_org uuid, p_actor uuid, p_doc jsonb, p_moves jsonb)
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE v_doc public.fac_documents; v_parent public.fac_documents; v_order public.fac_documents; v_over record;
  -- More than ordered may be made, but never may more come back than was sent.
  v_extra numeric := COALESCE((p_doc->>'order_tolerance')::numeric, (p_doc->>'tolerance')::numeric, 0);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  SELECT * INTO v_doc FROM public.fac_documents
  WHERE organization_id = p_org AND request_key = (p_doc->>'request_key')::uuid;
  IF FOUND THEN RETURN v_doc; END IF;

  IF p_doc->>'parent_id' IS NOT NULL OR p_doc->>'kind' = 'production' THEN
    SELECT * INTO v_parent FROM public.fac_documents
    WHERE id = (p_doc->>'parent_id')::uuid AND organization_id = p_org AND kind IN ('work_order', 'jobwork_out');
    IF NOT FOUND THEN RAISE EXCEPTION 'Work order not found' USING ERRCODE = 'P0002'; END IF;
    -- A receipt belongs to a challan, and the challan to a work order, if there is one.
    IF v_parent.kind = 'work_order' THEN v_order := v_parent;
    ELSE SELECT * INTO v_order FROM public.fac_documents WHERE id = v_parent.parent_id AND organization_id = p_org AND kind = 'work_order'; END IF;
  END IF;
  -- What is still outside may always come back, even when the order was closed meanwhile.
  IF v_order.status <> 'open' AND v_parent.id = v_order.id THEN
    RAISE EXCEPTION '% is %', v_order.doc_no, CASE v_order.status WHEN 'done' THEN 'closed' ELSE v_order.status END USING ERRCODE = 'P0001';
  END IF;

  v_doc := public.fn_fac_post_document(p_org, p_actor, p_doc, p_moves);
  IF v_order.id IS NULL THEN RETURN v_doc; END IF;
  -- The last stage can be done outside too. `finishes` is then for the challan, and this for the order.
  IF jsonb_array_length(COALESCE(v_doc.data->'order_finishes', '[]')) > 0 THEN
    PERFORM public.fn_fac_progress(p_org, v_order.id, v_doc.data->'order_finishes', 1, v_extra);
  END IF;

  SELECT l->>'size' AS size, (l->>'qty')::numeric AS ordered, m.qty AS made INTO v_over
  FROM jsonb_array_elements(v_order.lines) l
  JOIN (SELECT x.size, sum(x.qty) AS qty FROM (
      SELECT v.size, v.qty FROM public.fac_movements v JOIN public.fn_fac_work_order_papers(p_org, v_order.id) d ON d.id = v.document_id
      WHERE v.item_id = (v_order.data->>'article_id')::uuid
      UNION ALL SELECT a.size, a.qty FROM public.fn_fac_work_order_away(p_org, v_order.id) a WHERE a.makes) x GROUP BY 1) m
    ON m.size = COALESCE(l->>'size', '')
  WHERE m.qty > (l->>'qty')::numeric * (1 + v_extra / 100) LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION '%This makes %, but % is for %', CASE WHEN COALESCE(v_over.size, '') = '' THEN '' ELSE 'Size ' || v_over.size || ': ' END,
      trim_scale(v_over.made), v_order.doc_no, trim_scale(v_over.ordered) USING ERRCODE = 'P0001';
  END IF;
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

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_fac_setup(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH names AS (
    SELECT kind, jsonb_agg(jsonb_build_object('id', id, 'code', code, 'name', name)
      ORDER BY CASE WHEN kind IN ('worker', 'job_worker') THEN name END, created_at, code) AS list
    FROM public.fac_masters WHERE organization_id = p_org AND kind IN ('place', 'stage', 'worker', 'job_worker') AND is_active GROUP BY kind
  ), parties AS (
    SELECT type, jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY name) AS list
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

-- Materials, or finished products, with their stock. What lies at a stage or with a job
-- worker is "in progress", not stock, unless that is the place asked for.
CREATE OR REPLACE FUNCTION public.fn_fac_stock_list(
  p_org uuid, p_search text, p_filter text, p_place uuid, p_limit integer, p_offset integer, p_kind text
) RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH away AS (
    SELECT COALESCE(array_agg(id), '{}') AS ids FROM public.fac_masters WHERE organization_id = p_org AND kind IN ('stage', 'job_worker') AND id IS DISTINCT FROM p_place
  ), items AS (
    SELECT m.id, m.parent_id, m.code, m.name, m.unit, m.reorder_level, m.data->>'category' AS category,
      COALESCE(s.qty, 0) AS qty, COALESCE(s.value, 0) AS value, COALESCE(s.in_progress, 0) AS in_progress,
      m.reorder_level > 0 AND COALESCE(s.qty, 0) <= m.reorder_level AS is_low
    FROM public.fac_masters m CROSS JOIN away
    -- Looked up item by item: a join is slow until Postgres has counted a new table.
    LEFT JOIN LATERAL (
      SELECT sum(b.qty) FILTER (WHERE NOT b.place_id = ANY (away.ids)) AS qty,
        sum(b.value) FILTER (WHERE NOT b.place_id = ANY (away.ids)) AS value,
        sum(b.qty) FILTER (WHERE b.place_id = ANY (away.ids)) AS in_progress
      FROM public.fac_stock b
      WHERE b.organization_id = p_org AND b.item_id = m.id AND (p_place IS NULL OR b.place_id = p_place)
    ) s ON true
    WHERE m.organization_id = p_org AND m.kind = p_kind AND m.is_active
      AND (p_search IS NULL OR m.name ILIKE '%' || p_search || '%' OR m.code ILIKE '%' || p_search || '%')
  ), matching AS (
    SELECT * FROM items WHERE CASE p_filter WHEN 'low' THEN is_low WHEN 'out' THEN qty = 0 WHEN 'in' THEN qty > 0 ELSE true END
  ), page AS (
    SELECT p.*, COALESCE(o.qty, 0) AS on_order FROM matching p LEFT JOIN public.fn_fac_on_order(p_org) o ON o.item_id = p.id
    ORDER BY p.name, p.id LIMIT p_limit OFFSET p_offset
  )
  SELECT jsonb_build_object(
    'data', (SELECT COALESCE(jsonb_agg(to_jsonb(page) - 'parent_id' || jsonb_build_object('sizes', y.data->>'sizes') ORDER BY page.name, page.id), '[]')
      FROM page LEFT JOIN public.fac_masters y ON y.id = page.parent_id),
    'total', (SELECT count(*) FROM matching),
    'counts', (SELECT jsonb_build_object('all', count(*), 'in', count(*) FILTER (WHERE qty > 0),
      'low', count(*) FILTER (WHERE is_low), 'out', count(*) FILTER (WHERE qty = 0)) FROM items),
    'value', (SELECT COALESCE(sum(value), 0) FROM matching));
$$;

CREATE OR REPLACE FUNCTION public.fn_fac_document_list(
  p_org uuid, p_kind text, p_search text, p_status text, p_party uuid, p_limit integer, p_offset integer
) RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH docs AS (
    SELECT d.id, d.kind, d.doc_no, d.doc_date, d.due_date, d.status, d.progress, d.party_ledger_id, l.name AS party,
      jsonb_array_length(d.lines) AS line_count, d.total_qty, d.total_amount,
      -- The recipe and the material used are long, and only their own page shows them.
      d.data - 'recipe' - 'materials' AS data, d.version, d.created_at,
      d.status = 'open' AND d.due_date < CURRENT_DATE AS is_late
    FROM public.fac_documents d LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
    WHERE d.organization_id = p_org AND d.kind = p_kind AND (p_party IS NULL OR d.party_ledger_id = p_party)
      AND (p_search IS NULL OR d.doc_no ILIKE '%' || p_search || '%' OR l.name ILIKE '%' || p_search || '%'
        OR EXISTS (SELECT 1 FROM unnest(ARRAY['bill_no', 'issued_to', 'customer_po', 'articles', 'order_no', 'worker', 'stage', 'job_worker']) k
                   WHERE d.data->>k ILIKE '%' || p_search || '%'))
  ), matching AS (
    SELECT * FROM docs WHERE CASE WHEN p_status = 'late' THEN is_late WHEN p_status IS NULL THEN true ELSE status = p_status END
  )
  SELECT jsonb_build_object(
    'data', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.doc_date DESC, x.created_at DESC, x.id), '[]')
      FROM (SELECT * FROM matching ORDER BY doc_date DESC, created_at DESC, id LIMIT p_limit OFFSET p_offset) x),
    'total', (SELECT count(*) FROM matching),
    'counts', (SELECT jsonb_build_object('all', count(*), 'open', count(*) FILTER (WHERE status = 'open'),
      'late', count(*) FILTER (WHERE is_late), 'done', count(*) FILTER (WHERE status = 'done'),
      'cancelled', count(*) FILTER (WHERE status = 'cancelled')) FROM docs));
$$;

-- Where every piece of a work order is, and what material it needs and has used.
--   flow     by stage and size: "made" there so far, and "waiting" there now
--   away     with job workers, by challan
--   rejects  by stage and size
CREATE OR REPLACE FUNCTION public.fn_fac_work_order_state(p_org uuid, p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH wo AS (
    SELECT id, total_qty, data, (data->>'article_id')::uuid AS article_id FROM public.fac_documents
    WHERE id = p_id AND organization_id = p_org AND kind = 'work_order'
  ), entries AS (
    SELECT id, status, lines, data FROM public.fn_fac_work_order_papers(p_org, p_id)
  ), moves AS (
    SELECT v.item_id, v.place_id, v.size, v.qty, v.reverses_id IS NOT NULL AS is_reversal, p.kind = 'job_worker' AS is_away
    FROM public.fac_movements v JOIN entries e ON e.id = v.document_id JOIN public.fac_masters p ON p.id = v.place_id
  )
  SELECT jsonb_build_object(
    'flow', (SELECT COALESCE(jsonb_agg(to_jsonb(f)), '[]') FROM (
      SELECT m.place_id, m.size, sum(m.qty) AS waiting,
        COALESCE(sum(m.qty) FILTER (WHERE (m.qty > 0) <> m.is_reversal), 0) AS made
      FROM moves m JOIN wo ON wo.article_id = m.item_id WHERE NOT m.is_away GROUP BY 1, 2) f),
    'away', (SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.doc_no), '[]') FROM public.fn_fac_work_order_away(p_org, p_id) a),
    'rejects', (SELECT COALESCE(jsonb_agg(to_jsonb(r)), '[]') FROM (
      SELECT e.data->>'stage_id' AS stage_id, COALESCE(l->>'size', '') AS size,
        sum(COALESCE((l->>'rejected')::numeric, 0)) AS rejected, sum(COALESCE((l->>'rework')::numeric, 0)) AS rework
      FROM entries e, jsonb_array_elements(e.lines) l WHERE e.status <> 'cancelled' AND (l ? 'rejected' OR l ? 'rework') GROUP BY 1, 2) r),
    'needs', (SELECT COALESCE(jsonb_agg(to_jsonb(n) ORDER BY n.name), '[]') FROM (
      SELECT i.id AS item_id, i.name, i.unit, b.needed,
        COALESCE((SELECT -sum(m.qty) FROM moves m WHERE m.item_id = i.id), 0) AS used,
        COALESCE((SELECT sum(m.qty) FROM moves m WHERE m.item_id = i.id AND m.is_away), 0) AS away,
        COALESCE((SELECT sum(s.qty) FROM public.fac_stock s WHERE s.organization_id = p_org AND s.item_id = i.id
                  AND s.place_id::text = wo.data->>'place_id'), 0) AS in_stock
      -- A piece rejected at a stage had used the material of that stage and all before it, and is made again.
      FROM wo, LATERAL (
        SELECT (x->>'item_id')::uuid AS item_id, round(sum((x->>'qty')::numeric * (wo.total_qty + COALESCE((
          SELECT sum((l->>'rejected')::numeric) FROM entries e
          CROSS JOIN jsonb_array_elements(e.lines) l
          JOIN jsonb_array_elements(wo.data->'recipe'->'route') WITH ORDINALITY AS at(stage, n) ON at.stage->>'stage_id' = e.data->>'stage_id'
          WHERE e.status <> 'cancelled' AND at.n >= used_at.n), 0))), 3) AS needed
        FROM jsonb_array_elements(wo.data->'recipe'->'bom') x
        JOIN jsonb_array_elements(wo.data->'recipe'->'route') WITH ORDINALITY AS used_at(stage, n) ON used_at.stage->>'stage_id' = x->>'stage_id'
        GROUP BY 1) b
      JOIN public.fac_masters i ON i.id = b.item_id AND i.organization_id = p_org) n))
  FROM wo;
$$;

-- `fn_fac_wage_work` is in 111.
CREATE OR REPLACE FUNCTION public.fn_fac_document_get(p_org uuid, p_kind text, p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$ BEGIN RETURN (
  SELECT to_jsonb(d) - 'request_key' || jsonb_build_object(
    'party', l.name, 'party_gstin', l.gstin, 'created_by_name', u.name,
    'parent', (SELECT jsonb_build_object('id', p.id, 'kind', p.kind, 'doc_no', p.doc_no) FROM public.fac_documents p WHERE p.id = d.parent_id),
    'children', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'doc_no', c.doc_no, 'doc_date', c.doc_date,
        'status', c.status) ORDER BY c.created_at), '[]') FROM public.fac_documents c WHERE c.parent_id = d.id),
    'place', (SELECT name FROM public.fac_masters WHERE organization_id = p_org AND id::text = d.data->>'place_id'),
    'items', (SELECT COALESCE(jsonb_object_agg(m.id, jsonb_build_object('code', m.code, 'name', m.name, 'unit', m.unit, 'sizes', y.data->>'sizes',
        'hsn', COALESCE(m.data->>'hsn', y.data->>'hsn'))), '{}')
      FROM public.fac_masters m LEFT JOIN public.fac_masters y ON y.id = m.parent_id WHERE m.organization_id = p_org
        AND m.id IN (SELECT (x->>'item_id')::uuid FROM jsonb_array_elements(d.lines) x)),
    'movements', (SELECT COALESCE(jsonb_agg(jsonb_build_object('item_id', v.item_id, 'lot', v.lot, 'qty', v.qty, 'value', v.value,
        'is_reversal', v.reverses_id IS NOT NULL) ORDER BY v.id), '[]') FROM public.fac_movements v WHERE v.document_id = d.id))
  -- How much of each line of a customer's order already has a work order.
  || CASE d.kind WHEN 'sales_order' THEN jsonb_build_object('lines', (
      SELECT COALESCE(jsonb_agg(x || jsonb_build_object('planned', COALESCE(w.qty, 0)) ORDER BY n), '[]')
      FROM jsonb_array_elements(d.lines) WITH ORDINALITY AS t(x, n)
      LEFT JOIN (SELECT (cl->>'parent_line')::int AS line, sum((cl->>'qty')::numeric) AS qty
                 FROM public.fac_documents c, jsonb_array_elements(c.lines) cl
                 WHERE c.parent_id = d.id AND c.kind = 'work_order' AND c.status <> 'cancelled' GROUP BY 1) w ON w.line = (x->>'line')::int))
    WHEN 'work_order' THEN public.fn_fac_work_order_state(p_org, d.id)
    WHEN 'wage_sheet' THEN jsonb_build_object(
      'work', public.fn_fac_wage_work(p_org, (d.data->>'after')::date, d.doc_date),
      'voucher_no', (SELECT voucher_no FROM public.acc_vouchers WHERE id = d.voucher_id))
    WHEN 'jobwork_out' THEN jsonb_build_object('job_worker', (SELECT data || jsonb_build_object('name', name)
      FROM public.fac_masters WHERE organization_id = p_org AND id::text = d.data->>'job_worker_id'))
    ELSE '{}'::jsonb END
  FROM public.fac_documents d
  LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
  LEFT JOIN public.users u ON u.id = d.created_by
  WHERE d.id = p_id AND d.organization_id = p_org AND d.kind = p_kind);
END $$;

-- The dashboard: material, what is on its way or outside, and where the work is.
-- Wage sheets are left out: not everyone who sees it may see them.
CREATE OR REPLACE FUNCTION public.fn_fac_board(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH low AS (SELECT public.fn_fac_stock_list(p_org, NULL, 'low', NULL, 8, 0, 'material') AS r),
  orders AS (SELECT public.fn_fac_document_list(p_org, 'purchase_order', NULL, 'open', NULL, 500, 0) AS r),
  jobs AS (SELECT public.fn_fac_document_list(p_org, 'jobwork_out', NULL, 'open', NULL, 500, 0) AS r),
  open_work AS (
    SELECT d.id, d.kind, d.doc_no, d.due_date, d.status, d.progress, d.total_qty, d.data->>'articles' AS article, l.name AS party,
      d.due_date < CURRENT_DATE AS is_late, d.created_at,
      (SELECT COALESCE(sum((x->>'done')::numeric), 0) FROM jsonb_array_elements(d.lines) x) AS finished,
      (SELECT COALESCE(jsonb_object_agg(s.place_id, s.qty), '{}') FROM (
        SELECT b.place_id, sum(b.qty) AS qty FROM public.fac_stock b JOIN public.fac_masters p ON p.id = b.place_id AND p.kind = 'stage'
        WHERE b.organization_id = p_org AND b.item_id = (d.data->>'article_id')::uuid AND b.lot = d.doc_no AND b.qty > 0 GROUP BY 1) s) AS waiting,
      (SELECT COALESCE(sum(a.qty), 0) FROM public.fn_fac_work_order_away(p_org, d.id) a) AS away
    FROM public.fac_documents d LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
    WHERE d.organization_id = p_org AND d.kind = 'work_order' AND d.status = 'open'
    ORDER BY d.due_date NULLS LAST, d.created_at LIMIT 50
  )
  SELECT jsonb_build_object(
    'stock_value', (SELECT COALESCE(sum(value), 0) FROM public.fac_stock WHERE organization_id = p_org),
    'materials', (SELECT r->'counts' FROM low), 'low_stock', (SELECT r->'data' FROM low),
    'orders', (SELECT r->'counts' FROM orders),
    'open_orders', (SELECT COALESCE(jsonb_agg(o ORDER BY o->>'due_date' NULLS LAST), '[]') FROM (
      SELECT o FROM orders, jsonb_array_elements(r->'data') o ORDER BY o->>'due_date' NULLS LAST LIMIT 8) x),
    'jobs', (SELECT r->'counts' FROM jobs),
    'open_jobs', (SELECT COALESCE(jsonb_agg(o ORDER BY o->>'due_date'), '[]') FROM (
      SELECT o FROM jobs, jsonb_array_elements(r->'data') o ORDER BY o->>'due_date' LIMIT 8) x),
    'work', (SELECT jsonb_build_object('open', count(*), 'late', count(*) FILTER (WHERE due_date < CURRENT_DATE))
      FROM public.fac_documents WHERE organization_id = p_org AND kind = 'work_order' AND status = 'open'),
    'open_work', (SELECT COALESCE(jsonb_agg(to_jsonb(w) ORDER BY w.due_date NULLS LAST, w.created_at), '[]') FROM open_work w),
    'recent', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]') FROM (
      SELECT d.id, d.kind, d.doc_no, d.doc_date, d.status, d.progress, jsonb_array_length(d.lines) AS line_count, d.created_at, COALESCE(d.data->>'job_worker', l.name) AS party
      FROM public.fac_documents d LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
      WHERE d.organization_id = p_org AND d.kind <> 'wage_sheet' ORDER BY d.created_at DESC LIMIT 8) x));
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

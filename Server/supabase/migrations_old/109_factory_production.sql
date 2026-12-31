-- 109: making things. Products with colours and a recipe, customer orders, work
-- orders and the work done at each stage. No new table: see docs/FACTORY_MODULE_PLAN.md.
-- Safe to run more than once. Run after 107 and 108.
--
-- A stage is a place. "Cutting" holds what is cut and waits for the next stage, so
-- work in progress is ordinary stock whose lot is the number of its work order.

-- ---------------------------------------------------------------------------
-- Saving
-- ---------------------------------------------------------------------------

-- A product with its colours. Each colour is an item of its own (`article`), and
-- the product keeps the recipe, so ten sizes in five colours need one recipe.
CREATE OR REPLACE FUNCTION public.fn_fac_save_style(
  p_org uuid, p_row jsonb, p_colours jsonb, p_prefix text, p_id uuid DEFAULT NULL, p_version integer DEFAULT NULL
) RETURNS public.fac_masters LANGUAGE plpgsql AS $$
DECLARE
  v_style public.fac_masters; v_old public.fac_masters; v_new public.fac_masters;
  v_colour jsonb; v_name text; v_row jsonb; v_kept uuid[] := '{}';
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  v_style := public.fn_fac_save_master(p_org, 'style', p_row, p_prefix, p_id, p_version);

  -- With no colours, the product itself is the one thing that is made.
  IF jsonb_array_length(p_colours) = 0 THEN p_colours := '[{"name":""}]'; END IF;
  FOR v_colour IN SELECT c FROM jsonb_array_elements(p_colours) c LOOP
    v_name := btrim(COALESCE(v_colour->>'name', ''));
    v_old := NULL;
    -- By id when it is only renamed, else by name, which also brings back an old colour.
    SELECT * INTO v_old FROM public.fac_masters
    WHERE organization_id = p_org AND kind = 'article' AND parent_id = v_style.id AND NOT id = ANY (v_kept)
      AND (id = (v_colour->>'id')::uuid OR lower(COALESCE(data->>'colour', '')) = lower(v_name))
    ORDER BY (id = (v_colour->>'id')::uuid) DESC NULLS LAST LIMIT 1;
    v_row := jsonb_build_object(
      'code', v_style.code || CASE WHEN v_name = '' THEN '' ELSE '-' || upper(regexp_replace(v_name, '\s+', '-', 'g')) END,
      'name', btrim(v_style.name || ' ' || v_name), 'unit', v_style.unit, 'is_active', v_style.is_active,
      'data', jsonb_build_object('colour', v_name));
    IF v_old.id IS NULL THEN
      v_new := public.fn_fac_save_master(p_org, 'article', v_row, 'A');
      UPDATE public.fac_masters SET parent_id = v_style.id WHERE id = v_new.id;
    ELSE
      v_new := public.fn_fac_save_master(p_org, 'article', v_row, 'A', v_old.id, v_old.version);
    END IF;
    v_kept := v_kept || v_new.id;
  END LOOP;

  FOR v_old IN SELECT * FROM public.fac_masters
    WHERE organization_id = p_org AND kind = 'article' AND parent_id = v_style.id AND is_active AND NOT id = ANY (v_kept) LOOP
    PERFORM public.fn_fac_save_master(p_org, 'article', '{"is_active":false}', 'A', v_old.id, v_old.version);
  END LOOP;
  SELECT * INTO v_old FROM public.fac_masters a
  WHERE a.organization_id = p_org AND a.kind = 'article' AND a.parent_id = v_style.id AND NOT a.is_active
    AND EXISTS (SELECT 1 FROM public.fac_documents d WHERE d.organization_id = p_org AND d.status = 'open'
      AND d.kind IN ('sales_order', 'work_order') AND d.lines @> jsonb_build_array(jsonb_build_object('item_id', a.id))) LIMIT 1;
  IF v_old.id IS NOT NULL THEN
    RAISE EXCEPTION '% is on an open order', v_old.name USING ERRCODE = 'P0001';
  END IF;

  -- Only this function writes articles, so the copy on the product is always right.
  UPDATE public.fac_masters SET data = data || jsonb_build_object('colours', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', COALESCE(data->>'colour', '')) ORDER BY array_position(v_kept, id)), '[]')
    FROM public.fac_masters WHERE id = ANY (v_kept)))
  WHERE id = v_style.id RETURNING * INTO v_style;
  RETURN v_style;
END $$;

-- How much of an order is done. Lines of a purchase order can have different units,
-- so each counts the same; a work order is all one product, so its pieces are counted.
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
    RAISE EXCEPTION 'Line % would be more than ordered', v_over USING ERRCODE = 'P0001';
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

-- Saves the work done at one stage. Never lets more be started than was ordered;
-- a rejected piece may be started again, because it no longer counts.
CREATE OR REPLACE FUNCTION public.fn_fac_post_production(p_org uuid, p_actor uuid, p_doc jsonb, p_moves jsonb)
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE v_doc public.fac_documents; v_order public.fac_documents; v_over record;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  SELECT * INTO v_doc FROM public.fac_documents
  WHERE organization_id = p_org AND request_key = (p_doc->>'request_key')::uuid;
  IF FOUND THEN RETURN v_doc; END IF;

  SELECT * INTO v_order FROM public.fac_documents
  WHERE id = (p_doc->>'parent_id')::uuid AND organization_id = p_org AND kind = 'work_order';
  IF NOT FOUND THEN RAISE EXCEPTION 'Work order not found' USING ERRCODE = 'P0002'; END IF;
  IF v_order.status <> 'open' THEN
    RAISE EXCEPTION '% is %', v_order.doc_no, CASE v_order.status WHEN 'done' THEN 'closed' ELSE v_order.status END USING ERRCODE = 'P0001';
  END IF;
  v_doc := public.fn_fac_post_document(p_org, p_actor, p_doc, p_moves);

  SELECT l->>'size' AS size, (l->>'qty')::numeric AS ordered, m.qty AS made INTO v_over
  FROM jsonb_array_elements(v_order.lines) l
  JOIN (SELECT v.size, sum(v.qty) AS qty FROM public.fac_movements v JOIN public.fac_documents d ON d.id = v.document_id
        WHERE d.parent_id = v_order.id AND v.item_id = (v_order.data->>'article_id')::uuid GROUP BY 1) m
    ON m.size = COALESCE(l->>'size', '')
  WHERE m.qty > (l->>'qty')::numeric * (1 + COALESCE((p_doc->>'tolerance')::numeric, 0) / 100) LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION '%This makes %, but % is for %', CASE WHEN COALESCE(v_over.size, '') = '' THEN '' ELSE 'Size ' || v_over.size || ': ' END,
      trim_scale(v_over.made), v_order.doc_no, trim_scale(v_over.ordered) USING ERRCODE = 'P0001';
  END IF;
  RETURN v_doc;
END $$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_fac_setup(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH names AS (
    SELECT kind, jsonb_agg(jsonb_build_object('id', id, 'code', code, 'name', name)
      ORDER BY CASE WHEN kind = 'worker' THEN name END, created_at, code) AS list
    FROM public.fac_masters WHERE organization_id = p_org AND kind IN ('place', 'stage', 'worker') AND is_active GROUP BY kind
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
    'suppliers', COALESCE((SELECT list FROM parties WHERE type = 'vendor'), '[]'),
    'customers', COALESCE((SELECT list FROM parties WHERE type = 'customer'), '[]'));
$$;

-- Materials, or finished products, with their stock. What still lies at a stage is
-- "in progress", not stock.
DROP FUNCTION IF EXISTS public.fn_fac_stock_list(uuid, text, text, uuid, integer, integer);
CREATE OR REPLACE FUNCTION public.fn_fac_stock_list(
  p_org uuid, p_search text, p_filter text, p_place uuid, p_limit integer, p_offset integer, p_kind text
) RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH stage AS (
    SELECT COALESCE(array_agg(id), '{}') AS ids FROM public.fac_masters WHERE organization_id = p_org AND kind = 'stage'
  ), items AS (
    SELECT m.id, m.parent_id, m.code, m.name, m.unit, m.reorder_level, m.data->>'category' AS category,
      COALESCE(s.qty, 0) AS qty, COALESCE(s.value, 0) AS value, COALESCE(s.in_progress, 0) AS in_progress,
      m.reorder_level > 0 AND COALESCE(s.qty, 0) <= m.reorder_level AS is_low
    FROM public.fac_masters m CROSS JOIN stage
    -- Looked up item by item: a join is slow until Postgres has counted a new table.
    LEFT JOIN LATERAL (
      SELECT sum(b.qty) FILTER (WHERE NOT b.place_id = ANY (stage.ids)) AS qty,
        sum(b.value) FILTER (WHERE NOT b.place_id = ANY (stage.ids)) AS value,
        sum(b.qty) FILTER (WHERE b.place_id = ANY (stage.ids)) AS in_progress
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

CREATE OR REPLACE FUNCTION public.fn_fac_item_ledger(p_org uuid, p_item uuid, p_limit integer, p_offset integer)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'id', m.id, 'code', m.code, 'name', m.name, 'unit', m.unit, 'reorder_level', m.reorder_level,
    'balances', (SELECT COALESCE(jsonb_agg(jsonb_build_object('place', p.name, 'lot', s.lot, 'size', s.size, 'qty', s.qty,
        'value', s.value, 'first_in', s.first_in) ORDER BY p.kind, p.name, s.first_in, s.lot, s.size), '[]')
      FROM public.fac_stock s JOIN public.fac_masters p ON p.id = s.place_id
      WHERE s.organization_id = p_org AND s.item_id = m.id AND s.qty > 0),
    'total', (SELECT count(*) FROM public.fac_movements WHERE organization_id = p_org AND item_id = m.id),
    'movements', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.moved_on DESC, x.id DESC), '[]') FROM (
      SELECT v.id, v.moved_on, v.qty, v.value, v.lot, v.size, v.reason, v.reverses_id IS NOT NULL AS is_reversal,
        p.name AS place, d.id AS document_id, d.kind, d.doc_no, l.name AS party
      FROM public.fac_movements v
      JOIN public.fac_documents d ON d.id = v.document_id
      JOIN public.fac_masters p ON p.id = v.place_id
      LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
      WHERE v.organization_id = p_org AND v.item_id = m.id
      ORDER BY v.moved_on DESC, v.id DESC LIMIT p_limit OFFSET p_offset) x))
  FROM public.fac_masters m WHERE m.id = p_item AND m.organization_id = p_org AND m.kind IN ('material', 'article');
$$;

-- The sheet for a stock count. It counts materials, so finished products are left out.
CREATE OR REPLACE FUNCTION public.fn_fac_place_stock(p_org uuid, p_place uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('item_id', m.id, 'code', m.code, 'name', m.name, 'unit', m.unit,
    'lot', s.lot, 'qty', s.qty) ORDER BY m.name, s.first_in, s.lot), '[]')
  FROM public.fac_stock s JOIN public.fac_masters m ON m.id = s.item_id
  WHERE s.organization_id = p_org AND s.place_id = p_place AND s.qty > 0 AND m.kind = 'material';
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
        OR EXISTS (SELECT 1 FROM unnest(ARRAY['bill_no', 'issued_to', 'customer_po', 'articles', 'order_no', 'worker', 'stage']) k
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
--   rejects  by stage and size
CREATE OR REPLACE FUNCTION public.fn_fac_work_order_state(p_org uuid, p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH wo AS (
    SELECT id, total_qty, data, (data->>'article_id')::uuid AS article_id FROM public.fac_documents
    WHERE id = p_id AND organization_id = p_org AND kind = 'work_order'
  ), entries AS (
    SELECT id, status, lines, data FROM public.fac_documents WHERE parent_id = p_id AND organization_id = p_org AND kind = 'production'
  ), moves AS (
    SELECT v.item_id, v.place_id, v.size, v.qty, v.reverses_id IS NOT NULL AS is_reversal
    FROM public.fac_movements v JOIN entries e ON e.id = v.document_id
  )
  SELECT jsonb_build_object(
    'flow', (SELECT COALESCE(jsonb_agg(to_jsonb(f)), '[]') FROM (
      SELECT m.place_id, m.size, sum(m.qty) AS waiting,
        COALESCE(sum(m.qty) FILTER (WHERE (m.qty > 0) <> m.is_reversal), 0) AS made
      FROM moves m JOIN wo ON wo.article_id = m.item_id GROUP BY 1, 2) f),
    'rejects', (SELECT COALESCE(jsonb_agg(to_jsonb(r)), '[]') FROM (
      SELECT e.data->>'stage_id' AS stage_id, COALESCE(l->>'size', '') AS size,
        sum(COALESCE((l->>'rejected')::numeric, 0)) AS rejected, sum(COALESCE((l->>'rework')::numeric, 0)) AS rework
      FROM entries e, jsonb_array_elements(e.lines) l WHERE e.status <> 'cancelled' AND (l ? 'rejected' OR l ? 'rework') GROUP BY 1, 2) r),
    'needs', (SELECT COALESCE(jsonb_agg(to_jsonb(n) ORDER BY n.name), '[]') FROM (
      SELECT i.id AS item_id, i.name, i.unit, b.needed,
        COALESCE((SELECT -sum(m.qty) FROM moves m WHERE m.item_id = i.id), 0) AS used,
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

CREATE OR REPLACE FUNCTION public.fn_fac_document_get(p_org uuid, p_kind text, p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT to_jsonb(d) - 'request_key' || jsonb_build_object(
    'party', l.name, 'party_gstin', l.gstin, 'created_by_name', u.name,
    'parent', (SELECT jsonb_build_object('id', p.id, 'kind', p.kind, 'doc_no', p.doc_no) FROM public.fac_documents p WHERE p.id = d.parent_id),
    'children', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'doc_no', c.doc_no, 'doc_date', c.doc_date,
        'status', c.status) ORDER BY c.created_at), '[]') FROM public.fac_documents c WHERE c.parent_id = d.id),
    'place', (SELECT name FROM public.fac_masters WHERE organization_id = p_org AND id::text = d.data->>'place_id'),
    'items', (SELECT COALESCE(jsonb_object_agg(m.id, jsonb_build_object('code', m.code, 'name', m.name, 'unit', m.unit, 'sizes', y.data->>'sizes')), '{}')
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
    ELSE '{}'::jsonb END
  FROM public.fac_documents d
  LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
  LEFT JOIN public.users u ON u.id = d.created_by
  WHERE d.id = p_id AND d.organization_id = p_org AND d.kind = p_kind;
$$;

-- The dashboard: material, what is on its way, and where the work is.
CREATE OR REPLACE FUNCTION public.fn_fac_board(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH low AS (SELECT public.fn_fac_stock_list(p_org, NULL, 'low', NULL, 8, 0, 'material') AS r),
  orders AS (SELECT public.fn_fac_document_list(p_org, 'purchase_order', NULL, 'open', NULL, 500, 0) AS r),
  open_work AS (
    SELECT d.id, d.kind, d.doc_no, d.due_date, d.status, d.progress, d.total_qty, d.data->>'articles' AS article, l.name AS party,
      d.due_date < CURRENT_DATE AS is_late, d.created_at,
      (SELECT COALESCE(sum((x->>'done')::numeric), 0) FROM jsonb_array_elements(d.lines) x) AS finished,
      (SELECT COALESCE(jsonb_object_agg(s.place_id, s.qty), '{}') FROM (
        SELECT b.place_id, sum(b.qty) AS qty FROM public.fac_stock b JOIN public.fac_masters p ON p.id = b.place_id AND p.kind = 'stage'
        WHERE b.organization_id = p_org AND b.item_id = (d.data->>'article_id')::uuid AND b.lot = d.doc_no AND b.qty > 0 GROUP BY 1) s) AS waiting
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
    'work', (SELECT jsonb_build_object('open', count(*), 'late', count(*) FILTER (WHERE due_date < CURRENT_DATE))
      FROM public.fac_documents WHERE organization_id = p_org AND kind = 'work_order' AND status = 'open'),
    'open_work', (SELECT COALESCE(jsonb_agg(to_jsonb(w) ORDER BY w.due_date NULLS LAST, w.created_at), '[]') FROM open_work w),
    'recent', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]') FROM (
      SELECT d.id, d.kind, d.doc_no, d.doc_date, d.status, d.progress, jsonb_array_length(d.lines) AS line_count, d.created_at, l.name AS party
      FROM public.fac_documents d LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
      WHERE d.organization_id = p_org ORDER BY d.created_at DESC LIMIT 8) x));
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

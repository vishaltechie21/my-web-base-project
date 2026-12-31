-- 153_factory_reads.sql
-- Factory: lists, stock and the start page

BEGIN;

SET LOCAL check_function_bodies = off;

-- Reading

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

-- What each open purchase order still has to bring, by item.
CREATE OR REPLACE FUNCTION public.fn_fac_on_order(p_org uuid)
RETURNS TABLE (item_id uuid, qty numeric) LANGUAGE sql STABLE AS $$
  SELECT (l->>'item_id')::uuid, sum(GREATEST((l->>'qty')::numeric - COALESCE((l->>'done')::numeric, 0), 0))
  FROM public.fac_documents d, jsonb_array_elements(d.lines) l
  WHERE d.organization_id = p_org AND d.kind = 'purchase_order' AND d.status = 'open'
  GROUP BY 1;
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

-- One material: where it lies now, and its last movements with the paper behind each one.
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

-- Only the server may call these functions
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_fac\_%' LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

COMMIT;

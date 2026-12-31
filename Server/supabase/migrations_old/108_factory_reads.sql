-- 108: what the Factory screens read. One function per screen, so opening a
-- screen is one request and totals are added up here, not in the browser.
-- Safe to run more than once.

-- Everything a form needs for its dropdowns, in one answer.
CREATE OR REPLACE FUNCTION public.fn_fac_setup(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'settings', (SELECT jsonb_build_object('id', id, 'version', version, 'data', data)
                 FROM public.fac_masters WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory'),
    'places', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'name', name) ORDER BY created_at), '[]')
               FROM public.fac_masters WHERE organization_id = p_org AND kind = 'place' AND is_active),
    'suppliers', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY name), '[]')
                  FROM public.acc_ledgers WHERE organization_id = p_org AND type = 'vendor' AND is_active));
$$;

-- What each open purchase order still has to bring, by item.
CREATE OR REPLACE FUNCTION public.fn_fac_on_order(p_org uuid)
RETURNS TABLE (item_id uuid, qty numeric) LANGUAGE sql STABLE AS $$
  SELECT (l->>'item_id')::uuid, sum(GREATEST((l->>'qty')::numeric - COALESCE((l->>'done')::numeric, 0), 0))
  FROM public.fac_documents d, jsonb_array_elements(d.lines) l
  WHERE d.organization_id = p_org AND d.kind = 'purchase_order' AND d.status = 'open'
  GROUP BY 1;
$$;

-- Materials with their stock. "low" is at or under the reorder level, "out" is nothing left.
CREATE OR REPLACE FUNCTION public.fn_fac_stock_list(
  p_org uuid, p_search text, p_filter text, p_place uuid, p_limit integer, p_offset integer
) RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH items AS (
    SELECT m.id, m.code, m.name, m.unit, m.reorder_level, m.data->>'category' AS category,
      COALESCE(s.qty, 0) AS qty, COALESCE(s.value, 0) AS value,
      m.reorder_level > 0 AND COALESCE(s.qty, 0) <= m.reorder_level AS is_low
    FROM public.fac_masters m
    -- Looked up item by item: a join is slow until Postgres has counted a new table.
    LEFT JOIN LATERAL (
      SELECT sum(b.qty) AS qty, sum(b.value) AS value FROM public.fac_stock b
      WHERE b.organization_id = p_org AND b.item_id = m.id AND (p_place IS NULL OR b.place_id = p_place)
    ) s ON true
    WHERE m.organization_id = p_org AND m.kind = 'material' AND m.is_active
      AND (p_search IS NULL OR m.name ILIKE '%' || p_search || '%' OR m.code ILIKE '%' || p_search || '%')
  ), matching AS (
    SELECT * FROM items WHERE CASE p_filter WHEN 'low' THEN is_low WHEN 'out' THEN qty = 0 WHEN 'in' THEN qty > 0 ELSE true END
  ), page AS (
    SELECT p.*, COALESCE(o.qty, 0) AS on_order FROM matching p LEFT JOIN public.fn_fac_on_order(p_org) o ON o.item_id = p.id
    ORDER BY p.name, p.id LIMIT p_limit OFFSET p_offset
  )
  SELECT jsonb_build_object(
    'data', (SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY name, id), '[]') FROM page),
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
        'value', s.value, 'first_in', s.first_in) ORDER BY p.name, s.first_in, s.lot), '[]')
      FROM public.fac_stock s JOIN public.fac_masters p ON p.id = s.place_id
      WHERE s.organization_id = p_org AND s.item_id = m.id AND s.qty > 0),
    'total', (SELECT count(*) FROM public.fac_movements WHERE organization_id = p_org AND item_id = m.id),
    'movements', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.moved_on DESC, x.id DESC), '[]') FROM (
      SELECT v.id, v.moved_on, v.qty, v.value, v.lot, v.reason, v.reverses_id IS NOT NULL AS is_reversal,
        p.name AS place, d.id AS document_id, d.kind, d.doc_no, l.name AS party
      FROM public.fac_movements v
      JOIN public.fac_documents d ON d.id = v.document_id
      JOIN public.fac_masters p ON p.id = v.place_id
      LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
      WHERE v.organization_id = p_org AND v.item_id = m.id
      ORDER BY v.moved_on DESC, v.id DESC LIMIT p_limit OFFSET p_offset) x))
  FROM public.fac_masters m WHERE m.id = p_item AND m.organization_id = p_org AND m.kind = 'material';
$$;

-- What lies in one place, as the sheet for a stock count.
CREATE OR REPLACE FUNCTION public.fn_fac_place_stock(p_org uuid, p_place uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('item_id', m.id, 'code', m.code, 'name', m.name, 'unit', m.unit,
    'lot', s.lot, 'qty', s.qty) ORDER BY m.name, s.first_in, s.lot), '[]')
  FROM public.fac_stock s JOIN public.fac_masters m ON m.id = s.item_id
  WHERE s.organization_id = p_org AND s.place_id = p_place AND s.qty > 0;
$$;

-- A page of one kind of paper, with the counts for the filter chips.
CREATE OR REPLACE FUNCTION public.fn_fac_document_list(
  p_org uuid, p_kind text, p_search text, p_status text, p_party uuid, p_limit integer, p_offset integer
) RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH docs AS (
    SELECT d.id, d.kind, d.doc_no, d.doc_date, d.due_date, d.status, d.progress, d.party_ledger_id, l.name AS party,
      jsonb_array_length(d.lines) AS line_count, d.total_amount, d.data, d.version, d.created_at,
      d.status = 'open' AND d.due_date < CURRENT_DATE AS is_late
    FROM public.fac_documents d LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
    WHERE d.organization_id = p_org AND d.kind = p_kind AND (p_party IS NULL OR d.party_ledger_id = p_party)
      AND (p_search IS NULL OR d.doc_no ILIKE '%' || p_search || '%' OR l.name ILIKE '%' || p_search || '%'
        OR d.data->>'bill_no' ILIKE '%' || p_search || '%' OR d.data->>'issued_to' ILIKE '%' || p_search || '%')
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

-- One paper with everything its page shows.
CREATE OR REPLACE FUNCTION public.fn_fac_document_get(p_org uuid, p_kind text, p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT to_jsonb(d) - 'request_key' || jsonb_build_object(
    'party', l.name, 'party_gstin', l.gstin, 'created_by_name', u.name,
    'parent', (SELECT jsonb_build_object('id', p.id, 'kind', p.kind, 'doc_no', p.doc_no) FROM public.fac_documents p WHERE p.id = d.parent_id),
    'children', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'doc_no', c.doc_no, 'doc_date', c.doc_date,
        'status', c.status) ORDER BY c.created_at), '[]') FROM public.fac_documents c WHERE c.parent_id = d.id),
    'place', (SELECT name FROM public.fac_masters WHERE organization_id = p_org AND id::text = d.data->>'place_id'),
    'items', (SELECT COALESCE(jsonb_object_agg(m.id, jsonb_build_object('code', m.code, 'name', m.name, 'unit', m.unit)), '{}')
      FROM public.fac_masters m WHERE m.organization_id = p_org
        AND m.id IN (SELECT (x->>'item_id')::uuid FROM jsonb_array_elements(d.lines) x)),
    'movements', (SELECT COALESCE(jsonb_agg(jsonb_build_object('item_id', v.item_id, 'lot', v.lot, 'qty', v.qty, 'value', v.value,
        'is_reversal', v.reverses_id IS NOT NULL) ORDER BY v.id), '[]') FROM public.fac_movements v WHERE v.document_id = d.id))
  FROM public.fac_documents d
  LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
  LEFT JOIN public.users u ON u.id = d.created_by
  WHERE d.id = p_id AND d.organization_id = p_org AND d.kind = p_kind;
$$;

-- The factory dashboard.
CREATE OR REPLACE FUNCTION public.fn_fac_board(p_org uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH low AS (SELECT public.fn_fac_stock_list(p_org, NULL, 'low', NULL, 8, 0) AS r),
  orders AS (SELECT public.fn_fac_document_list(p_org, 'purchase_order', NULL, 'open', NULL, 500, 0) AS r)
  SELECT jsonb_build_object(
    'stock_value', (SELECT COALESCE(sum(value), 0) FROM public.fac_stock WHERE organization_id = p_org),
    'materials', (SELECT r->'counts' FROM low), 'low_stock', (SELECT r->'data' FROM low),
    'orders', (SELECT r->'counts' FROM orders),
    'open_orders', (SELECT COALESCE(jsonb_agg(o ORDER BY o->>'due_date' NULLS LAST), '[]') FROM (
      SELECT o FROM orders, jsonb_array_elements(r->'data') o ORDER BY o->>'due_date' NULLS LAST LIMIT 8) x),
    'recent', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]') FROM (
      SELECT d.id, d.kind, d.doc_no, d.doc_date, d.status, d.progress, jsonb_array_length(d.lines) AS line_count, d.created_at, l.name AS party
      FROM public.fac_documents d LEFT JOIN public.acc_ledgers l ON l.id = d.party_ledger_id
      WHERE d.organization_id = p_org ORDER BY d.created_at DESC LIMIT 8) x));
$$;

CREATE INDEX IF NOT EXISTS idx_fac_documents_recent ON public.fac_documents (organization_id, created_at DESC);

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

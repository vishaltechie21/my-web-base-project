-- 158_factory_reports.sql
-- Factory: costs and vouchers

BEGIN;

SET LOCAL check_function_bodies = off;

-- 113: reports for the owner and the CA. Reads only. Run after 112. Safe to run more than once.

-- Every bill, credit note and supplier bill of the factory in a period, with its Accounts
-- entries. Cancelled ones are listed too, because no number may be missing.
CREATE OR REPLACE FUNCTION public.fn_fac_trade_vouchers(p_org uuid, p_from date, p_to date)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.type, x.date, x.no), '[]') FROM (
    SELECT v.id, v.voucher_type AS type, v.voucher_no AS no, v.voucher_date AS date, v.reference_no, v.is_cancelled, v.narration, v.total_amount AS total,
      p.name AS party, v.metadata->'factory_bill' AS bill, d.id AS document_id, d.kind, d.doc_no,
      (SELECT a.ref_no FROM public.acc_bill_allocations a WHERE a.voucher_id = v.id LIMIT 1) AS bill_ref,
      (SELECT a.ref_type FROM public.acc_bill_allocations a WHERE a.voucher_id = v.id LIMIT 1) AS bill_ref_type,
      (SELECT jsonb_agg(jsonb_build_object('ledger_id', e.ledger_id, 'ledger', l.name, 'code', l.code, 'type', l.type, 'gstin', l.gstin,
          'state_code', l.state_code, 'is_party', l.id = v.party_ledger_id, 'dr_cr', e.dr_cr, 'amount', e.amount) ORDER BY e.line_no)
        FROM (SELECT ledger_id, dr_cr, sum(amount) AS amount, min(line_no) AS line_no FROM public.acc_voucher_lines WHERE voucher_id = v.id GROUP BY 1, 2) e
        JOIN public.acc_ledgers l ON l.id = e.ledger_id) AS entries
    FROM public.acc_vouchers v
    LEFT JOIN public.acc_ledgers p ON p.id = v.party_ledger_id
    LEFT JOIN public.fac_documents d ON d.id = v.source_entity_id AND d.organization_id = p_org
    WHERE v.organization_id = p_org AND v.source_module = 'factory' AND v.voucher_type IN ('sales_invoice', 'credit_note', 'purchase_invoice')
      AND v.voucher_date BETWEEN p_from AND p_to) x;
$$;

-- What it cost to make, and what was earned.
--   made  each work order that finished something in the period, with all it has cost so far
--   sold  each product sent in the period, less what came back
CREATE OR REPLACE FUNCTION public.fn_fac_costs(p_org uuid, p_from date, p_to date)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH active AS (
    SELECT DISTINCT CASE d.kind WHEN 'jobwork_in' THEN (SELECT c.parent_id FROM public.fac_documents c WHERE c.id = d.parent_id) ELSE d.parent_id END AS id
    FROM public.fac_movements v JOIN public.fac_documents d ON d.id = v.document_id AND d.kind IN ('production', 'jobwork_in') AND d.status <> 'cancelled'
    JOIN public.fac_masters i ON i.id = v.item_id AND i.kind = 'article' JOIN public.fac_masters p ON p.id = v.place_id AND p.kind = 'place'
    WHERE v.organization_id = p_org AND v.moved_on BETWEEN p_from AND p_to AND v.qty > 0
  ), made AS (
    SELECT w.id, w.doc_no, w.status, w.data->>'articles' AS article, w.total_qty AS ordered, s.*,
      (SELECT COALESCE(sum((l->>'rejected')::numeric), 0) FROM public.fn_fac_work_order_papers(p_org, w.id) e, jsonb_array_elements(e.lines) l
        WHERE e.status <> 'cancelled' AND l->>'item_id' = w.data->>'article_id') AS rejected,
      (SELECT COALESCE(sum(e.total_amount), 0) FROM public.fn_fac_work_order_papers(p_org, w.id) e WHERE e.kind = 'jobwork_in' AND e.status <> 'cancelled') AS job_work
    FROM active a JOIN public.fac_documents w ON w.id = a.id AND w.kind = 'work_order' CROSS JOIN LATERAL (
      SELECT COALESCE(sum(v.qty) FILTER (WHERE i.kind = 'article' AND p.kind = 'place'), 0) AS finished,
        COALESCE(sum(v.value) FILTER (WHERE i.kind = 'article' AND p.kind = 'place'), 0) AS finished_cost,
        COALESCE(-sum(v.value) FILTER (WHERE i.kind = 'material'), 0) AS material, COALESCE(sum(v.pay_amount), 0) AS wages
      FROM public.fac_movements v JOIN public.fn_fac_work_order_papers(p_org, w.id) e ON e.id = v.document_id
      JOIN public.fac_masters i ON i.id = v.item_id JOIN public.fac_masters p ON p.id = v.place_id) s
  ), trade AS (
    -- Damaged goods that came back are paid back to the customer, but not in stock again.
    SELECT (l->>'item_id')::uuid AS item_id, CASE d.kind WHEN 'dispatch' THEN 1 ELSE -1 END * ((l->>'qty')::numeric + COALESCE((l->>'rejected')::numeric, 0)) AS qty,
      COALESCE((l->>'rate')::numeric, 0) * (1 - COALESCE((v.metadata->'factory_bill'->>'discount_percent')::numeric, 0) / 100) AS rate, 0 AS cost
    FROM public.fac_documents d CROSS JOIN LATERAL jsonb_array_elements(d.lines) l
    -- The discount is on the bill of the dispatch, also for what came back from it.
    LEFT JOIN public.fac_documents p ON p.id = CASE d.kind WHEN 'dispatch' THEN d.id ELSE d.parent_id END
    LEFT JOIN public.acc_vouchers v ON v.id = p.voucher_id AND NOT v.is_cancelled
    WHERE d.organization_id = p_org AND d.kind IN ('dispatch', 'sales_return') AND d.status = 'done' AND d.doc_date BETWEEN p_from AND p_to
    UNION ALL
    SELECT v.item_id, 0, 0, -v.value FROM public.fac_movements v JOIN public.fac_documents d ON d.id = v.document_id
    WHERE v.organization_id = p_org AND d.kind IN ('dispatch', 'sales_return') AND d.status = 'done' AND v.moved_on BETWEEN p_from AND p_to
  )
  SELECT jsonb_build_object(
    'made', (SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.doc_no), '[]') FROM made m WHERE m.finished > 0),
    'sold', (SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.name), '[]') FROM (
      SELECT i.id, i.code, i.name, i.unit, sum(t.qty) AS qty, round(sum(t.qty * t.rate), 2) AS sales, sum(t.cost) AS cost
      FROM trade t JOIN public.fac_masters i ON i.id = t.item_id GROUP BY i.id) s));
$$;

-- Only the server may call these functions
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_fac\_%' LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

COMMIT;

-- Tell the API about the new tables
NOTIFY pgrst, 'reload schema';

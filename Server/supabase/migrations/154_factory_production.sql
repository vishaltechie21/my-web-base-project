-- 154_factory_production.sql
-- Factory: styles, work orders and production

BEGIN;

SET LOCAL check_function_bodies = off;

-- 109: making things. Products with colours and a recipe, customer orders, work
-- orders and the work done at each stage. No new table: see docs/FACTORY_MODULE_PLAN.md.
-- Safe to run more than once. Run after 107 and 108.
--
-- A stage is a place. "Cutting" holds what is cut and waits for the next stage, so
-- work in progress is ordinary stock whose lot is the number of its work order.

-- Saving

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

-- Only the server may call these functions
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_fac\_%' LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

COMMIT;

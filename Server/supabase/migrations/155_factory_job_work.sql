-- 155_factory_job_work.sql
-- Factory: work sent outside

BEGIN;

SET LOCAL check_function_bodies = off;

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

-- Only the server may call these functions
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_fac\_%' LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

COMMIT;

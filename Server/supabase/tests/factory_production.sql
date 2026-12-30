-- Production checks, on the lists that factory_scenarios.sql left behind. One work
-- order goes through three stages with rejects, and every piece must be accounted for.
\pset tuples_only on
INSERT INTO fac_masters(organization_id,kind,code,name) VALUES
 (pg_temp.org(),'stage','G1','Cutting'),(pg_temp.org(),'stage','G2','Stitching'),(pg_temp.org(),'stage','G3','Lasting');
SELECT pg_temp.post('{"kind":"goods_receipt"}', jsonb_build_array(
  jsonb_build_object('item_id',pg_temp.id('LEA'),'place_id',pg_temp.id('STORE'),'lot','P1','qty',300,'unit_cost',100),
  jsonb_build_object('item_id',pg_temp.id('SOLE'),'place_id',pg_temp.id('STORE'),'lot','P1','qty',300,'unit_cost',50))) \g /dev/null

-- a product and its colours
SELECT (fn_fac_save_style(pg_temp.org(),'{"name":"Derby","code":"D1","unit":"pair","data":{"sizes":"8, 9"}}','[{"name":"Black"},{"name":"Tan Brown"}]','P')).id AS sty \gset
SELECT pg_temp.ok('each colour becomes an item', (SELECT string_agg(code||'|'||name,',' ORDER BY code)='D1-BLACK|Derby Black,D1-TAN-BROWN|Derby Tan Brown' FROM fac_masters WHERE parent_id=:'sty'));
SELECT id AS blk FROM fac_masters WHERE code='D1-BLACK' \gset
SELECT id AS tan FROM fac_masters WHERE code='D1-TAN-BROWN' \gset
SELECT version AS v FROM fac_masters WHERE id=:'sty' \gset
SELECT version AS v FROM fn_fac_save_style(pg_temp.org(),'{"name":"Derby Classic"}',jsonb_build_array(jsonb_build_object('id',:'blk','name','Jet Black')),'P',:'sty',:v) \gset
SELECT pg_temp.ok('a renamed colour is the same item, a removed one is closed', (SELECT name='Derby Classic Jet Black' AND is_active FROM fac_masters WHERE id=:'blk') AND (SELECT NOT is_active FROM fac_masters WHERE id=:'tan'));
SELECT version AS v FROM fn_fac_save_style(pg_temp.org(),'{"name":"Derby"}',jsonb_build_array(jsonb_build_object('id',:'blk','name','Black'),'{"name":"tan brown"}'::jsonb),'P',:'sty',:v) \gset
SELECT pg_temp.ok('a colour that comes back is not made twice', (SELECT count(*)=2 AND bool_and(is_active) FROM fac_masters WHERE parent_id=:'sty') AND (SELECT data->'colours'->0->>'name'='Black' FROM fac_masters WHERE id=:'sty'));
SELECT pg_temp.fails('same colour twice', format($q$SELECT fn_fac_save_style(pg_temp.org(),'{"name":"Derby"}','[{"name":"Red"},{"name":"red"}]','P',%L,%s)$q$,:'sty',:v));
SELECT (fn_fac_save_style(pg_temp.org(),'{"name":"Robot toy","unit":"pcs"}','[]','P')).id AS toy \gset
SELECT pg_temp.ok('a product without colours is one item', (SELECT count(*)=1 AND max(name)='Robot toy' FROM fac_masters WHERE parent_id=:'toy'));

-- a customer order and its work order: 10 of size 8, 10 of size 9
SELECT (pg_temp.post(jsonb_build_object('kind','sales_order','lines',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',10),jsonb_build_object('line',2,'item_id',:'blk','size','9','qty',15))))).id AS so \gset
SELECT id AS wo2, doc_no AS wono FROM pg_temp.post(jsonb_build_object('kind','work_order','parent_id',:'so','total_qty',20,
  'lines',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',10,'parent_line',1),jsonb_build_object('line',2,'item_id',:'blk','size','9','qty',10,'parent_line',2)),
  'data',jsonb_build_object('article_id',:'blk','articles','Derby Black','place_id',pg_temp.id('STORE'),'recipe',jsonb_build_object(
    'route',jsonb_build_array(jsonb_build_object('stage_id',pg_temp.id('G1')),jsonb_build_object('stage_id',pg_temp.id('G2')),jsonb_build_object('stage_id',pg_temp.id('G3'))),
    'bom',jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('LEA'),'qty',2,'stage_id',pg_temp.id('G1')),jsonb_build_object('item_id',pg_temp.id('SOLE'),'qty',1,'stage_id',pg_temp.id('G3'))))))) \gset
SELECT pg_temp.ok('the customer order shows what is planned', (SELECT (d->'lines'->0->>'planned')::numeric=10 AND (d->'lines'->1->>'planned')::numeric=10 FROM fn_fac_document_get(pg_temp.org(),'sales_order',:'so') d));
SELECT pg_temp.fails('drop a colour that is on an open order', format($q$SELECT fn_fac_save_style(pg_temp.org(),'{"name":"Derby"}','[{"name":"Tan Brown"}]','P',%L,%s)$q$,:'sty',:v));

-- one stage of work: pieces leave `src`, arrive at `dst`
CREATE OR REPLACE FUNCTION pg_temp.work(wo uuid, stage text, moves jsonb, lines jsonb DEFAULT '[]', fin jsonb DEFAULT '[]', tol int DEFAULT 0) RETURNS uuid LANGUAGE sql AS $$
  SELECT (fn_fac_post_production(pg_temp.org(),NULL,jsonb_build_object('kind','production','prefix','PR','request_key',gen_random_uuid(),'parent_id',wo,'lines',lines,'finishes',fin,'tolerance',tol,'data',jsonb_build_object('stage_id',pg_temp.id(stage))),moves)).id $$;
CREATE OR REPLACE FUNCTION pg_temp.pcs(item uuid, place text, size text, lot text, qty numeric) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('item_id',item,'place_id',pg_temp.id(place),'size',size,'lot',lot,'qty',qty,'absorb',true) $$;
CREATE OR REPLACE FUNCTION pg_temp.mat(code text, qty numeric) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('item_id',pg_temp.id(code),'place_id',pg_temp.id('STORE'),'qty',-qty,'any_lot',true) $$;

SELECT pg_temp.work(:'wo2','G1',jsonb_build_array(pg_temp.mat('LEA',40),pg_temp.pcs(:'blk','G1','8',:'wono',10),pg_temp.pcs(:'blk','G1','9',:'wono',10))) AS cut2 \gset
SELECT pg_temp.fails('cut more than the work order', format('SELECT pg_temp.work(%L,%L,jsonb_build_array(pg_temp.pcs(%L,%L,%L,%L,1)))',:'wo2','G1',:'blk','G1','8',:'wono'));
SELECT pg_temp.ok('nothing of it is kept', (SELECT sum(qty)=20 FROM fac_stock WHERE item_id=:'blk'));
SELECT pg_temp.work(:'wo2','G2',jsonb_build_array(pg_temp.pcs(:'blk','G1','8',:'wono',-8),pg_temp.pcs(:'blk','G2','8',:'wono',6)),'[{"line":1,"size":"8","qty":6,"rejected":2,"rework":1}]') AS sti2 \gset
SELECT pg_temp.fails('stitch more than was cut', format('SELECT pg_temp.work(%L,%L,jsonb_build_array(pg_temp.pcs(%L,%L,%L,%L,-3),pg_temp.pcs(%L,%L,%L,%L,3)))',:'wo2','G2',:'blk','G1','8',:'wono',:'blk','G2','8',:'wono'));
SELECT pg_temp.work(:'wo2','G1',jsonb_build_array(pg_temp.mat('LEA',4),pg_temp.pcs(:'blk','G1','8',:'wono',2))) \g /dev/null
SELECT pg_temp.ok('rejected pieces may be cut again', (SELECT sum(qty)=20 FROM fac_stock WHERE item_id=:'blk'));
SELECT pg_temp.work(:'wo2','G3',jsonb_build_array(pg_temp.pcs(:'blk','G2','8',:'wono',-6),pg_temp.mat('SOLE',6),pg_temp.pcs(:'blk','STORE','8',:'wono',6)),'[]','[{"line":1,"qty":6}]') AS last2 \gset
SELECT fn_fac_document_get(pg_temp.org(),'work_order',:'wo2') AS w \gset
CREATE OR REPLACE FUNCTION pg_temp.at(w jsonb, place text, size text, what text) RETURNS numeric LANGUAGE sql AS $$ SELECT COALESCE((SELECT (f->>what)::numeric FROM jsonb_array_elements(w->'flow') f WHERE f->>'place_id'=pg_temp.id(place)::text AND f->>'size'=size),0) $$;
SELECT pg_temp.ok('where every piece is', pg_temp.at(:'w','G1','8','waiting')=4 AND pg_temp.at(:'w','G1','8','made')=12 AND pg_temp.at(:'w','G2','8','waiting')=0 AND pg_temp.at(:'w','G2','8','made')=6
  AND pg_temp.at(:'w','STORE','8','waiting')=6 AND pg_temp.at(:'w','G1','9','waiting')=10);
SELECT pg_temp.ok('rejects and rework by stage', (SELECT (r->>'rejected')::numeric=2 AND (r->>'rework')::numeric=1 AND r->>'stage_id'=pg_temp.id('G2')::text FROM jsonb_array_elements(:'w'::jsonb->'rejects') r));
SELECT pg_temp.ok('material needed, with what 2 rejected pairs need again, and used', (SELECT string_agg((n->>'name')||'='||trim_scale((n->>'needed')::numeric)||'/'||trim_scale((n->>'used')::numeric),',' ORDER BY n->>'name')='Black leather=44/44,Rubber sole=20/6' FROM jsonb_array_elements(:'w'::jsonb->'needs') n));
SELECT pg_temp.ok('the work order is 30% done', (SELECT progress=30 FROM fac_documents WHERE id=:'wo2'));
SELECT pg_temp.ok('the dashboard shows where the work is', (SELECT (o->'waiting'->>pg_temp.id('G1')::text)::numeric=14 AND (o->>'finished')::numeric=6 AND o->>'article'='Derby Black'
  FROM jsonb_array_elements(fn_fac_board(pg_temp.org())->'open_work') o WHERE o->>'id'=:'wo2'));
SELECT pg_temp.ok('finished and in progress are kept apart', (SELECT (r->'data'->0->>'qty')::numeric=6 AND (r->'data'->0->>'in_progress')::numeric=14 AND r->'data'->0->>'sizes'='8, 9' FROM fn_fac_stock_list(pg_temp.org(),'Derby Black',NULL,NULL,25,0,'article') r));
SELECT pg_temp.ok('products are not on the material list or count sheet', (SELECT (r->>'total')::numeric=0 FROM fn_fac_stock_list(pg_temp.org(),'Derby',NULL,NULL,25,0,'material') r)
  AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(fn_fac_place_stock(pg_temp.org(),pg_temp.id('STORE'))) x WHERE x->>'item_id'=:'blk'));
SELECT pg_temp.fails('cancel stitching after the pieces moved on', format('SELECT fn_fac_cancel_document(pg_temp.org(),NULL,%L,%L)',:'sti2','x'));
SELECT pg_temp.fails('close a colour that is being made', format($q$SELECT fn_fac_save_style(pg_temp.org(),'{"name":"Derby"}','[{"name":"Tan Brown"}]','P',%L,%s)$q$,:'sty',:v));
SELECT fn_fac_cancel_document(pg_temp.org(),NULL,:'last2','x') \g /dev/null
SELECT pg_temp.ok('a cancelled entry goes back to where it was', pg_temp.at(fn_fac_document_get(pg_temp.org(),'work_order',:'wo2'),'G2','8','waiting')=6
  AND pg_temp.at(fn_fac_document_get(pg_temp.org(),'work_order',:'wo2'),'STORE','8','made')=0 AND (SELECT progress=0 FROM fac_documents WHERE id=:'wo2'));
SELECT version AS wv FROM fac_documents WHERE id=:'wo2' \gset
SELECT fn_fac_update_document(pg_temp.org(),NULL,:'wo2',:wv,'{"status":"done"}') \g /dev/null
SELECT pg_temp.fails('work on a closed work order', format('SELECT pg_temp.work(%L,%L,jsonb_build_array(pg_temp.pcs(%L,%L,%L,%L,-1),pg_temp.pcs(%L,%L,%L,%L,1)))',:'wo2','G2',:'blk','G1','8',:'wono',:'blk','G2','8',:'wono'));
SELECT pg_temp.fails('work on another factory''s work order', format('SELECT fn_fac_post_production(pg_temp.org(%L),NULL,jsonb_build_object(%L,%L,%L,gen_random_uuid()),%L)','F2','parent_id',:'wo2','request_key','[]'));
SELECT pg_temp.ok('another factory sees no work', fn_fac_document_get(pg_temp.org('F2'),'work_order',:'wo2') IS NULL AND fn_fac_work_order_state(pg_temp.org('F2'),:'wo2') IS NULL
  AND jsonb_array_length(fn_fac_board(pg_temp.org('F2'))->'open_work')<=1);
SELECT pg_temp.ok('the browser may call none of it', NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE 'fn\_fac\_%' AND (has_function_privilege('anon',oid,'execute') OR has_function_privilege('authenticated',oid,'execute'))));
SELECT pg_temp.ok('ledger still equals stock', NOT EXISTS (SELECT 1 FROM (SELECT item_id,size,lot,place_id,sum(qty) q,sum(value) v FROM fac_movements GROUP BY 1,2,3,4) m FULL JOIN fac_stock s USING(item_id,size,lot,place_id) WHERE m.q IS DISTINCT FROM s.qty OR m.v IS DISTINCT FROM s.value));
-- leaves 25 of the leather for the twenty-at-once check that follows
SELECT pg_temp.post('{"kind":"stock_count"}', jsonb_build_array(
  jsonb_build_object('item_id',pg_temp.id('LEA'),'place_id',pg_temp.id('STORE'),'lot','L1','set_qty',0),
  jsonb_build_object('item_id',pg_temp.id('LEA'),'place_id',pg_temp.id('STORE'),'lot','P1','set_qty',25))) \g /dev/null

-- progress
INSERT INTO fac_documents(organization_id,kind,doc_no,status,lines,request_key) VALUES
 (pg_temp.org(),'work_order','WO-X1','open','[{"line":1,"qty":6},{"line":2,"qty":4}]',gen_random_uuid()),
 (pg_temp.org(),'purchase_order','PO-X1','open','[{"line":1,"qty":3000}]',gen_random_uuid());
SELECT fn_fac_progress(pg_temp.org(),id,CASE doc_no WHEN 'WO-X1' THEN '[{"line":1,"qty":2}]' ELSE '[{"line":1,"qty":2999}]' END::jsonb,1,0) FROM fac_documents WHERE doc_no IN ('WO-X1','PO-X1') \g /dev/null
SELECT pg_temp.ok('2 of 10 pairs is 20%, whatever their sizes', (SELECT progress=20 FROM fac_documents WHERE doc_no='WO-X1'));
SELECT pg_temp.ok('2,999 of 3,000 does not close an order', (SELECT status='open' AND progress=99.9 FROM fac_documents WHERE doc_no='PO-X1'));
DELETE FROM fac_documents WHERE doc_no IN ('WO-X1','PO-X1');

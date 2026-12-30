-- Factory checks: one 100-pair shoe order from leather to dispatch, and everything
-- that must be refused. Run with `npm run test:factory-db`.
SET client_min_messages = notice;
CREATE OR REPLACE FUNCTION pg_temp.id(c text, o text DEFAULT 'F1') RETURNS uuid LANGUAGE sql AS $$ SELECT m.id FROM fac_masters m JOIN users u ON u.id=m.organization_id WHERE m.code=c AND u.name=o $$;
CREATE OR REPLACE FUNCTION pg_temp.org(o text DEFAULT 'F1') RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM users WHERE name=o $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(label text, good boolean) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF good IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %',label; END IF; RAISE NOTICE 'ok  %',label; END $$;
CREATE OR REPLACE FUNCTION pg_temp.fails(label text, q text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
 BEGIN EXECUTE q; EXCEPTION WHEN others THEN RAISE NOTICE 'ok  % -> "%"',label,SQLERRM; RETURN; END; RAISE EXCEPTION 'FAIL (accepted): %',label; END $$;
CREATE OR REPLACE FUNCTION pg_temp.post(d jsonb, m jsonb DEFAULT '[]') RETURNS fac_documents LANGUAGE sql AS $$ SELECT fn_fac_post_document(pg_temp.org(),NULL,jsonb_build_object('request_key',gen_random_uuid(),'prefix',upper(left(d->>'kind',2)))||d,m) $$;
INSERT INTO users(name) VALUES('F1'),('F2');
INSERT INTO fac_masters(organization_id,kind,code,name,unit) SELECT org,k,c,n,u FROM (SELECT pg_temp.org() org) o, (VALUES
 ('material','LEA','Black leather','sqft'),('material','SOLE','Rubber sole','pair'),('article','A-BLK','Style A Black','pair'),
 ('place','STORE','Main store',null),('place','CUT','After cutting',null),('place','STI','After stitching',null),('place','FG','Finished goods',null),('place','REJ','Rejected',null),
 ('worker','W1','Ramesh',null),('worker','W2','Salim',null),('setting','factory','Settings',null)) v(k,c,n,u);
INSERT INTO fac_masters(organization_id,kind,code,name) VALUES (pg_temp.org('F2'),'material','X','Other factory item');

-- purchase: 150 sqft @120, 110 soles @80
SELECT (pg_temp.post('{"kind":"purchase_order","lines":[{"line":1,"qty":150},{"line":2,"qty":110}]}')).id AS po \gset
SELECT (pg_temp.post(jsonb_build_object('kind','goods_receipt','parent_id',:'po','finishes','[{"line":1,"qty":150},{"line":2,"qty":110}]'::jsonb),
 jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('LEA'),'place_id',pg_temp.id('STORE'),'lot','L1','qty',150,'unit_cost',120),
  jsonb_build_object('item_id',pg_temp.id('SOLE'),'place_id',pg_temp.id('STORE'),'lot','S1','qty',110,'unit_cost',80)))).id AS grn \gset
SELECT pg_temp.ok('PO becomes done from the receipt', (SELECT status='done' AND progress=100 FROM fac_documents WHERE id=:'po'));
SELECT pg_temp.fails('receive more than ordered', format($q$SELECT pg_temp.post(jsonb_build_object('kind','goods_receipt','parent_id',%L,'finishes','[{"line":1,"qty":1}]'::jsonb))$q$,:'po'));

-- work order, 4 sizes x 25
SELECT (pg_temp.post('{"kind":"work_order","lines":[{"line":1,"size":"8","qty":25},{"line":2,"size":"9","qty":25},{"line":3,"size":"10","qty":25},{"line":4,"size":"11","qty":25}]}')).id AS wo \gset
CREATE TEMP TABLE sz AS SELECT unnest(ARRAY['8','9','10','11']) s, unnest(ARRAY[1,2,3,4]) l;
-- cutting: 125 sqft used, pay 5/pair
SELECT (pg_temp.post(jsonb_build_object('kind','production','parent_id',:'wo'),
 (SELECT jsonb_agg(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('CUT'),'size',s,'lot','WO1','qty',25,'absorb',true,'worker_id',pg_temp.id('W1'),'pay_amount',125)) FROM sz)
 || jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('LEA'),'place_id',pg_temp.id('STORE'),'lot','L1','qty',-125)))).id AS cut \gset
SELECT pg_temp.ok('cutting value = 125x120 + 500 wages', (SELECT sum(value)=15500 AND sum(qty)=100 FROM fac_stock WHERE place_id=pg_temp.id('CUT')));
-- stitching: size 8 has 2 rejects, pay 20/good pair
SELECT (pg_temp.post(jsonb_build_object('kind','production','parent_id',:'wo'),
 (SELECT jsonb_agg(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('CUT'),'size',s,'lot','WO1','qty',-25)) FROM sz)
 || (SELECT jsonb_agg(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('STI'),'size',s,'lot','WO1','qty',CASE WHEN s='8' THEN 23 ELSE 25 END,'absorb',true,'worker_id',pg_temp.id('W2'),'pay_amount',CASE WHEN s='8' THEN 460 ELSE 500 END)) FROM sz)
 || jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('REJ'),'size','8','lot','WO1','qty',2,'reason','torn upper')))).id AS sti \gset
SELECT pg_temp.ok('good pairs carry the cost of rejects', (SELECT sum(value)=15500+1960 AND sum(qty)=98 FROM fac_stock WHERE place_id=pg_temp.id('STI')));
-- last stage: soles in, finished
SELECT (pg_temp.post(jsonb_build_object('kind','production','parent_id',:'wo','finishes','[{"line":1,"qty":23},{"line":2,"qty":25},{"line":3,"qty":25},{"line":4,"qty":25}]'::jsonb),
 (SELECT jsonb_agg(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('STI'),'size',s,'lot','WO1','qty',CASE WHEN s='8' THEN -23 ELSE -25 END)) FROM sz)
 || (SELECT jsonb_agg(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('FG'),'size',s,'lot','WO1','qty',CASE WHEN s='8' THEN 23 ELSE 25 END,'absorb',true)) FROM sz)
 || jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('SOLE'),'place_id',pg_temp.id('STORE'),'lot','S1','qty',-98)))).id AS fin \gset
SELECT pg_temp.ok('work order 98% done, still open', (SELECT progress=98 AND status='open' FROM fac_documents WHERE id=:'wo'));
SELECT pg_temp.ok('finished value = leather+soles+wages', (SELECT sum(value)=15000+7840+500+1960 FROM fac_stock WHERE place_id=pg_temp.id('FG')));
SELECT 'cost per pair' what, round(sum(value)/sum(qty),2) FROM fac_stock WHERE place_id=pg_temp.id('FG');
SELECT pg_temp.ok('wages by worker', (SELECT string_agg(name||'='||s,',' ORDER BY name)='Ramesh=500.00,Salim=1960.00' FROM (SELECT w.name,sum(pay_amount) s FROM fac_movements m JOIN fac_masters w ON w.id=m.worker_id GROUP BY 1)x));
SELECT pg_temp.fails('sell more than in stock', $q$SELECT pg_temp.post('{"kind":"dispatch"}', jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('FG'),'size','8','lot','WO1','qty',-24)))$q$);
SELECT pg_temp.fails('use another factory''s item', $q$SELECT pg_temp.post('{"kind":"goods_receipt"}', jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('X','F2'),'place_id',pg_temp.id('STORE'),'qty',1)))$q$);
SELECT pg_temp.fails('cancel cutting after pairs moved on', format('SELECT fn_fac_cancel_document(pg_temp.org(),NULL,%L,%L)',:'cut','x'));
SELECT (fn_fac_post_document(pg_temp.org('F2'),NULL,jsonb_build_object('kind','work_order','prefix','WO','request_key',gen_random_uuid()))).id AS other \gset
SELECT pg_temp.fails('link to another factory''s document', format($q$SELECT pg_temp.post(jsonb_build_object('kind','production','parent_id',%L))$q$,:'other'));
-- half-failing document leaves nothing
SELECT count(*) d0 FROM fac_documents \gset
SELECT pg_temp.fails('second line short', $q$SELECT pg_temp.post('{"kind":"issue"}', jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('LEA'),'place_id',pg_temp.id('STORE'),'lot','L1','qty',-1),jsonb_build_object('item_id',pg_temp.id('SOLE'),'place_id',pg_temp.id('STORE'),'lot','S1','qty',-999)))$q$);
SELECT pg_temp.ok('failed save leaves nothing behind', (SELECT count(*)=:d0 FROM fac_documents) AND (SELECT qty=25 FROM fac_stock WHERE item_id=pg_temp.id('LEA')));
-- dispatch with a real invoice through fn_acc_post_voucher
SELECT (pg_temp.post('{"kind":"dispatch"}', jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('FG'),'size','9','lot','WO1','qty',-10)))).id AS dis \gset
INSERT INTO acc_ledgers(organization_id,name,category,type) VALUES (pg_temp.org(),'Shop','asset','customer'),(pg_temp.org(),'Sales','income','general');
SELECT (fn_acc_post_voucher(jsonb_build_object('organization_id',pg_temp.org(),'voucher_type','sales_invoice','source_module','factory','source_entity_type','dispatch','source_entity_id',:'dis','lines',jsonb_build_array(
 jsonb_build_object('ledger_id',(SELECT id FROM acc_ledgers WHERE name='Shop'),'dr_cr','DR','amount',10000),jsonb_build_object('ledger_id',(SELECT id FROM acc_ledgers WHERE name='Sales'),'dr_cr','CR','amount',10000))))->>'id') AS vid \gset
SELECT pg_temp.fails('cancel a dispatch that has an invoice', format('SELECT fn_fac_cancel_document(pg_temp.org(),NULL,%L,%L)',:'dis','x'));
SELECT fn_acc_cancel_voucher(pg_temp.org(),:'vid',NULL,'test') \g /dev/null
SELECT pg_temp.ok('after the invoice is cancelled, dispatch can be', (SELECT status='cancelled' FROM fn_fac_cancel_document(pg_temp.org(),NULL,:'dis','x')));
-- job work: leather goes out and comes back
INSERT INTO fac_masters(organization_id,kind,code,name) VALUES (pg_temp.org(),'place','JW1','Job worker: Khan');
SELECT (pg_temp.post('{"kind":"jobwork_out","lines":[{"line":1,"qty":10},{"line":2,"qty":5}]}', jsonb_build_array(
 jsonb_build_object('item_id',pg_temp.id('LEA'),'place_id',pg_temp.id('STORE'),'lot','L1','qty',-10,'group','1'),jsonb_build_object('item_id',pg_temp.id('LEA'),'place_id',pg_temp.id('JW1'),'lot','L1','qty',10,'group','1','absorb',true),
 jsonb_build_object('item_id',pg_temp.id('SOLE'),'place_id',pg_temp.id('STORE'),'lot','S1','qty',-5,'group','2'),jsonb_build_object('item_id',pg_temp.id('SOLE'),'place_id',pg_temp.id('JW1'),'lot','S1','qty',5,'group','2','absorb',true)))).id AS jw \gset
SELECT pg_temp.ok('challan: groups keep costs apart', (SELECT string_agg(value::text,',' ORDER BY value)='400.00,1200.00' FROM fac_stock WHERE place_id=pg_temp.id('JW1')));
SELECT status FROM fn_fac_cancel_document(pg_temp.org(),NULL,:'jw','wrong party');
SELECT pg_temp.ok('cancel restores stock and value', (SELECT qty=25 AND value=3000 FROM fac_stock WHERE item_id=pg_temp.id('LEA') AND place_id=pg_temp.id('STORE')));
SELECT status FROM fn_fac_cancel_document(pg_temp.org(),NULL,:'fin','redo');
SELECT pg_temp.ok('cancel rolls work order back', (SELECT progress=0 AND status='open' FROM fac_documents WHERE id=:'wo'));
-- same request twice
SELECT gen_random_uuid() k \gset
SELECT (pg_temp.post(jsonb_build_object('kind','note','request_key',:'k'))).doc_no a \gset
SELECT (pg_temp.post(jsonb_build_object('kind','note','request_key',:'k'))).doc_no b \gset
SELECT pg_temp.ok('double click saves once', :'a'=:'b' AND (SELECT count(*)=1 FROM fac_documents WHERE kind='note'));
UPDATE fac_masters SET data='{"wages_closed_until":"2099-01-01"}' WHERE kind='setting';
SELECT pg_temp.fails('wage entry in a closed period', $q$SELECT pg_temp.post('{"kind":"production"}', jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('A-BLK'),'place_id',pg_temp.id('CUT'),'qty',1,'worker_id',pg_temp.id('W1'),'pay_amount',5)))$q$);
UPDATE fac_masters SET data='{}' WHERE kind='setting';

-- ---------------------------------------------------------------------------
-- Phase 1: buying and stock
-- ---------------------------------------------------------------------------
SELECT (fn_fac_save_master(pg_temp.org(),'material','{"name":"Thread","unit":"cone","reorder_level":20}')).id AS thr \gset
SELECT pg_temp.ok('blank code gets a number', (SELECT code='M-0001' AND version=1 FROM fac_masters WHERE id=:'thr'));
SELECT pg_temp.fails('same code twice', $q$SELECT fn_fac_save_master(pg_temp.org(),'material','{"name":"Copy","code":"M-0001"}')$q$);
SELECT pg_temp.fails('saving over someone else''s change', format('SELECT fn_fac_save_master(pg_temp.org(),%L,%L,%L,%L,9)','material','{"name":"X"}','M',:'thr'));
SELECT pg_temp.fails('change another factory''s material', format('SELECT fn_fac_save_master(pg_temp.org(%L),%L,%L,%L,%L,1)','F2','material','{"name":"X"}','M',:'thr'));

-- two lots, the older one first
SELECT pg_temp.post(jsonb_build_object('kind','goods_receipt','doc_date','2026-12-05'), jsonb_build_array(jsonb_build_object('item_id',:'thr','place_id',pg_temp.id('STORE'),'lot','NEW','qty',10,'unit_cost',50))) \g /dev/null
SELECT pg_temp.post(jsonb_build_object('kind','goods_receipt','doc_date','2026-12-01'), jsonb_build_array(jsonb_build_object('item_id',:'thr','place_id',pg_temp.id('STORE'),'lot','OLD','qty',10,'unit_cost',40))) \g /dev/null
SELECT pg_temp.post('{"kind":"material_issue"}', jsonb_build_array(
  jsonb_build_object('item_id',:'thr','place_id',pg_temp.id('STORE'),'qty',-8,'any_lot',true),
  jsonb_build_object('item_id',:'thr','place_id',pg_temp.id('STORE'),'qty',-7,'any_lot',true))) \g /dev/null
SELECT pg_temp.ok('issue takes the oldest lot first, across two lines', (SELECT string_agg(lot||'='||trim_scale(qty)||'@'||trim_scale(value),',' ORDER BY lot)='NEW=5@250,OLD=0@0' FROM fac_stock WHERE item_id=:'thr'));
SELECT pg_temp.fails('issue more than all lots hold', format($q$SELECT pg_temp.post('{"kind":"material_issue"}', jsonb_build_array(jsonb_build_object('item_id',%L,'place_id',pg_temp.id('STORE'),'qty',-6,'any_lot',true)))$q$,:'thr'));
SELECT pg_temp.fails('change the unit after stock moved', format('SELECT fn_fac_save_master(pg_temp.org(),%L,%L,%L,%L,1)','material','{"unit":"kg"}','M',:'thr'));
SELECT pg_temp.fails('close a material that has stock', format('SELECT fn_fac_save_master(pg_temp.org(),%L,%L,%L,%L,1)','material','{"is_active":false}','M',:'thr'));

-- counting
SELECT (pg_temp.post('{"kind":"stock_count"}', jsonb_build_array(
  jsonb_build_object('item_id',:'thr','place_id',pg_temp.id('STORE'),'lot','NEW','set_qty',7),
  jsonb_build_object('item_id',:'thr','place_id',pg_temp.id('STORE'),'lot','OLD','set_qty',0)))).id AS cnt \gset
SELECT pg_temp.ok('count adds the 2 found at the usual cost, and skips what is right',
  (SELECT count(*)=1 AND sum(qty)=2 AND sum(value)=100 FROM fac_movements WHERE document_id=:'cnt'));
SELECT pg_temp.post('{"kind":"stock_count"}', jsonb_build_array(jsonb_build_object('item_id',:'thr','place_id',pg_temp.id('STORE'),'lot','NEW','set_qty',0))) \g /dev/null
SELECT pg_temp.ok('count to zero empties quantity and value', (SELECT sum(qty)=0 AND sum(value)=0 FROM fac_stock WHERE item_id=:'thr'));

-- purchase order: part received, closed short, reopened by a cancelled receipt
SELECT (pg_temp.post(jsonb_build_object('kind','purchase_order','due_date','2020-01-01','lines',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'thr','qty',30))))).id AS po2 \gset
SELECT (pg_temp.post(jsonb_build_object('kind','goods_receipt','parent_id',:'po2','finishes','[{"line":1,"qty":12}]'::jsonb),
  jsonb_build_array(jsonb_build_object('item_id',:'thr','place_id',pg_temp.id('STORE'),'qty',12,'unit_cost',45)))).id AS rc2 \gset
SELECT pg_temp.ok('stock list shows low stock and what is on order', (SELECT r->'data'->0->>'is_low'='true' AND (r->'data'->0->>'on_order')::numeric=18 AND (r->>'total')::int=1 FROM fn_fac_stock_list(pg_temp.org(),'thread','low',NULL,25,0,'material') r));
SELECT pg_temp.ok('late orders are counted', (SELECT (r->'counts'->>'late')::int=1 AND (r->>'total')::int=1 FROM fn_fac_document_list(pg_temp.org(),'purchase_order',NULL,'late',NULL,25,0) r));
SELECT version AS ver FROM fac_documents WHERE id=:'po2' \gset
SELECT pg_temp.fails('change an order someone else changed', format('SELECT fn_fac_update_document(pg_temp.org(),NULL,%L,0,%L)',:'po2','{"status":"done"}'));
SELECT pg_temp.ok('close an order short', (SELECT status='done' AND progress=40 FROM fn_fac_update_document(pg_temp.org(),NULL,:'po2',:ver,'{"status":"done"}')));
SELECT pg_temp.ok('closed order is no longer on order', NOT EXISTS (SELECT 1 FROM fn_fac_on_order(pg_temp.org()) WHERE item_id=:'thr'));
SELECT pg_temp.fails('cancel an order that has receipts', format('SELECT fn_fac_cancel_document(pg_temp.org(),NULL,%L,%L)',:'po2','x'));
SELECT fn_fac_cancel_document(pg_temp.org(),NULL,:'rc2','wrong') \g /dev/null
SELECT pg_temp.ok('cancelled receipt reopens the order', (SELECT status='open' AND progress=0 FROM fac_documents WHERE id=:'po2'));

-- Excel import
SELECT gen_random_uuid() AS imp \gset
SELECT fn_fac_import_materials(pg_temp.org(),NULL,'[{"name":"Eyelet","unit":"pcs","opening_qty":500,"opening_rate":0.5},{"name":"Lace","code":"LACE","unit":"pair"},{"name":"thread","reorder_level":25}]',
  pg_temp.id('STORE'), jsonb_build_object('kind','stock_count','prefix','SC','request_key',:'imp'), 'M') AS res \gset
SELECT pg_temp.ok('import adds 2, updates 1 and books opening stock', (:'res'::jsonb->>'created')::int=2 AND (:'res'::jsonb->>'updated')::int=1
  AND (SELECT qty=500 AND value=250 FROM fac_stock s JOIN fac_masters m ON m.id=s.item_id WHERE m.name='Eyelet'));
SELECT fn_fac_import_materials(pg_temp.org(),NULL,'[{"name":"Eyelet","unit":"pcs","opening_qty":500,"opening_rate":0.5}]', pg_temp.id('STORE'), jsonb_build_object('kind','stock_count','prefix','SC','request_key',gen_random_uuid()), 'M') \g /dev/null
SELECT pg_temp.ok('loading the same file again does not double the stock', (SELECT sum(qty)=500 FROM fac_stock s JOIN fac_masters m ON m.id=s.item_id WHERE m.name='Eyelet'));
SELECT count(*) AS before FROM fac_masters \gset
SELECT pg_temp.fails('one bad row stops the whole file', $q$SELECT fn_fac_import_materials(pg_temp.org(),NULL,'[{"name":"Good","unit":"pcs"},{"name":"Bad","unit":"pcs","reorder_level":-5}]', pg_temp.id('STORE'), '{}', 'M')$q$);
SELECT pg_temp.ok('and nothing of it is kept', (SELECT count(*)=:before FROM fac_masters));

-- reads stay inside one factory, and the browser cannot call them
SELECT pg_temp.ok('another factory sees nothing', fn_fac_document_get(pg_temp.org('F2'),'purchase_order',:'po2') IS NULL
  AND fn_fac_item_ledger(pg_temp.org('F2'),:'thr',10,0) IS NULL
  AND (fn_fac_stock_list(pg_temp.org('F2'),'thread',NULL,NULL,25,0,'material')->>'total')::int=0
  AND (fn_fac_board(pg_temp.org('F2'))->>'stock_value')::numeric=0);
SELECT pg_temp.ok('board, setup, ledger and place sheet answer', fn_fac_board(pg_temp.org())->'open_orders'->0->>'doc_no' IS NOT NULL
  AND jsonb_array_length(fn_fac_setup(pg_temp.org())->'places')>=5
  AND jsonb_array_length(fn_fac_item_ledger(pg_temp.org(),:'thr',50,0)->'movements')=9
  AND jsonb_array_length(fn_fac_place_stock(pg_temp.org(),pg_temp.id('STORE')))>=2);
SELECT pg_temp.ok('only the API may call the functions', NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE 'fn\_fac\_%'
  AND (has_function_privilege('anon',oid,'execute') OR has_function_privilege('authenticated',oid,'execute') OR NOT has_function_privilege('service_role',oid,'execute'))));
SET ROLE authenticated;
SELECT count(*) AS seen FROM public.fac_masters \gset
RESET ROLE;
SELECT pg_temp.ok('the browser reads no factory rows', :seen=0);
SELECT pg_temp.ok('ledger always equals stock', NOT EXISTS (SELECT 1 FROM (SELECT item_id,size,lot,place_id,sum(qty) q,sum(value) v FROM fac_movements GROUP BY 1,2,3,4) m FULL JOIN fac_stock s USING(item_id,size,lot,place_id) WHERE m.q IS DISTINCT FROM s.qty OR m.v IS DISTINCT FROM s.value));

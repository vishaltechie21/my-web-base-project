-- Job work checks: 20 pairs are cut, stitched and lasted, partly outside. Nothing may be
-- lost on the way out or back, in quantity or in cost.
\pset tuples_only on
INSERT INTO fac_masters(organization_id,kind,code,name,unit,data) VALUES
 (pg_temp.org(),'material','THR','Thread','cone','{"hsn":"5508"}'),(pg_temp.org(),'material','DYE','Crust leather','sqft','{}'),
 (pg_temp.org(),'job_worker','J1','Salim Stitchers',NULL,'{"phone":"98","gstin":"09AAACH7409R1ZZ"}'),(pg_temp.org(),'job_worker','J2','Khan Cutters',NULL,'{}');
SELECT pg_temp.post('{"kind":"goods_receipt"}', jsonb_build_array(
  jsonb_build_object('item_id',pg_temp.id('THR'),'place_id',pg_temp.id('STORE'),'lot','T1','qty',4,'unit_cost',50),
  jsonb_build_object('item_id',pg_temp.id('THR'),'place_id',pg_temp.id('STORE'),'lot','T2','qty',10,'unit_cost',60),
  jsonb_build_object('item_id',pg_temp.id('DYE'),'place_id',pg_temp.id('STORE'),'lot','D1','qty',100,'unit_cost',80))) \g /dev/null

CREATE OR REPLACE FUNCTION pg_temp.wo(qty8 int, qty9 int) RETURNS fac_documents LANGUAGE sql AS $$
  SELECT pg_temp.post(jsonb_build_object('kind','work_order','total_qty',qty8+qty9,
    'lines',jsonb_build_array(jsonb_build_object('line',1,'item_id',b.id,'size','8','qty',qty8),jsonb_build_object('line',2,'item_id',b.id,'size','9','qty',qty9)),
    'data',jsonb_build_object('article_id',b.id,'articles','Derby Black','place_id',pg_temp.id('STORE'),'recipe',jsonb_build_object(
      'route',jsonb_build_array(jsonb_build_object('stage_id',pg_temp.id('G1')),jsonb_build_object('stage_id',pg_temp.id('G2')),jsonb_build_object('stage_id',pg_temp.id('G3'))),
      'bom',jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('THR'),'qty',0.5,'stage_id',pg_temp.id('G2')))))))
  FROM fac_masters b WHERE b.code='D1-BLACK' $$;
-- the same papers and moves the server plans
CREATE OR REPLACE FUNCTION pg_temp.job(kind text, parent uuid, jw text, stage text, lines jsonb, moves jsonb, more jsonb DEFAULT '{}', due date DEFAULT NULL) RETURNS fac_documents LANGUAGE sql AS $$
  SELECT fn_fac_post_production(pg_temp.org(),NULL,jsonb_build_object('kind',kind,'prefix',CASE kind WHEN 'jobwork_out' THEN 'JO' ELSE 'JI' END,'request_key',gen_random_uuid(),
    'status',CASE kind WHEN 'jobwork_out' THEN 'open' ELSE 'done' END,'due_date',due,'parent_id',parent,'lines',lines,'finishes',COALESCE(more->'finishes','[]'),
    'data',jsonb_build_object('job_worker_id',pg_temp.id(jw),'job_worker',jw,'stage_id',pg_temp.id(stage),'article_id',(SELECT id FROM fac_masters WHERE code='D1-BLACK'))||(more-'finishes')),moves) $$;
CREATE OR REPLACE FUNCTION pg_temp.send(item uuid, src text, jw text, size text, lot text, qty numeric) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('item_id',item,'place_id',pg_temp.id(src),'to_place_id',pg_temp.id(jw),'size',size,'qty',-qty)||CASE WHEN lot IS NULL THEN '{"any_lot":true}' ELSE jsonb_build_object('lot',lot) END $$;
CREATE OR REPLACE FUNCTION pg_temp.held(jw text) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(m.code||' '||s.size||' '||trim_scale(s.qty)||'@'||trim_scale(s.value),', ' ORDER BY m.code,s.size,s.lot),'') FROM fac_stock s JOIN fac_masters m ON m.id=s.item_id WHERE s.place_id=pg_temp.id(jw) AND s.qty>0 $$;
CREATE OR REPLACE FUNCTION pg_temp.accounted(wo uuid) RETURNS numeric LANGUAGE sql AS $$
  SELECT (SELECT COALESCE(sum((f->>'waiting')::numeric),0) FROM jsonb_array_elements(w->'flow') f)+(SELECT COALESCE(sum((a->>'qty')::numeric),0) FROM jsonb_array_elements(w->'away') a) FROM fn_fac_work_order_state(pg_temp.org(),wo) w $$;

SELECT id AS wo3, doc_no AS wono3 FROM pg_temp.wo(10,10) \gset
SELECT id AS blk FROM fac_masters WHERE code='D1-BLACK' \gset
-- cut in the factory at a cost of 10 a pair, then 12 pairs go out with 6 cones from two lots
SELECT pg_temp.work(:'wo3','G1',jsonb_build_array(pg_temp.pcs(:'blk','G1','8',:'wono3',10)||'{"extra_cost":100}',pg_temp.pcs(:'blk','G1','9',:'wono3',10))) \g /dev/null
SELECT sum(value) AS before FROM fac_stock WHERE organization_id=pg_temp.org() \gset
SELECT id AS jo, doc_no AS jono FROM pg_temp.job('jobwork_out',:'wo3','J1','G2',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',8,'rate',15),
    jsonb_build_object('line',2,'item_id',:'blk','size','9','qty',4,'rate',15),jsonb_build_object('line',3,'item_id',pg_temp.id('THR'),'qty',6)),
  jsonb_build_array(pg_temp.send(:'blk','G1','J1','8',:'wono3',8),pg_temp.send(:'blk','G1','J1','9',:'wono3',4),pg_temp.send(pg_temp.id('THR'),'STORE','J1','',NULL,6)),'{}',CURRENT_DATE-1) \gset
SELECT pg_temp.ok('sent pieces and material lie with the job worker, lot by lot at their own cost', pg_temp.held('J1')='D1-BLACK 8 8@40, D1-BLACK 9 4@20, THR  4@200, THR  2@120');
SELECT pg_temp.ok('sending changes no value', (SELECT sum(value)=:before FROM fac_stock WHERE organization_id=pg_temp.org()));
SELECT pg_temp.ok('all 20 pairs are accounted for, 12 of them outside', pg_temp.accounted(:'wo3')=20 AND (SELECT sum((a->>'qty')::numeric)=12 AND max(a->>'doc_no')=:'jono' FROM jsonb_array_elements(fn_fac_work_order_state(pg_temp.org(),:'wo3')->'away') a));
SELECT pg_temp.ok('material outside is shown apart from the store', (SELECT (n->>'away')::numeric=6 AND (n->>'used')::numeric=0 AND (n->>'in_stock')::numeric=8 FROM jsonb_array_elements(fn_fac_work_order_state(pg_temp.org(),:'wo3')->'needs') n)
  AND (SELECT (r->'data'->0->>'qty')::numeric=8 AND (r->'data'->0->>'in_progress')::numeric=6 FROM fn_fac_stock_list(pg_temp.org(),'Thread',NULL,NULL,25,0,'material') r)
  AND (SELECT (r->'data'->0->>'qty')::numeric=6 FROM fn_fac_stock_list(pg_temp.org(),'Thread',NULL,pg_temp.id('J1'),25,0,'material') r));
SELECT pg_temp.ok('the dashboard warns that it is late', (SELECT (b->'jobs'->>'late')::int=1 AND b->'open_jobs'->0->>'doc_no'=:'jono' AND (SELECT (o->>'away')::numeric=12 FROM jsonb_array_elements(b->'open_work') o WHERE o->>'id'=:'wo3') FROM fn_fac_board(pg_temp.org()) b));
SELECT pg_temp.fails('send more than was cut', format('SELECT pg_temp.job(%L,%L,%L,%L,%L,jsonb_build_array(pg_temp.send(%L,%L,%L,%L,%L,3)))','jobwork_out',:'wo3','J1','G2','[]',:'blk','G1','J1','8',:'wono3'));
SELECT pg_temp.fails('cancel the work order while pieces are outside', format('SELECT fn_fac_cancel_document(pg_temp.org(),NULL,%L,%L)',:'wo3','x'));
SELECT pg_temp.fails('close a job worker who holds material', format($q$SELECT fn_fac_save_master(pg_temp.org(),'job_worker','{"is_active":false}','J',%L,1)$q$,pg_temp.id('J1')));

-- back: 7 good and 1 bad of size 8, all of size 9; 5.5 cones used, half a cone returned; 15 a pair
SELECT id AS ji FROM pg_temp.job('jobwork_in',:'jo','J1','G2',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',7,'rejected',1),jsonb_build_object('line',2,'item_id',:'blk','size','9','qty',4)),
  jsonb_build_array(jsonb_build_object('item_id',:'blk','size','8','lot',:'wono3','place_id',pg_temp.id('J1'),'qty',-8),jsonb_build_object('item_id',:'blk','size','9','lot',:'wono3','place_id',pg_temp.id('J1'),'qty',-4),
    pg_temp.pcs(:'blk','G2','8',:'wono3',7)||'{"extra_cost":105}',pg_temp.pcs(:'blk','G2','9',:'wono3',4)||'{"extra_cost":60}',
    jsonb_build_object('item_id',pg_temp.id('THR'),'place_id',pg_temp.id('J1'),'any_lot',true,'qty',-5.5),
    pg_temp.send(pg_temp.id('THR'),'J1','STORE','','T2',0.5)),
  '{"finishes":[{"line":1,"qty":8},{"line":2,"qty":4},{"line":3,"qty":6}]}') \gset
SELECT pg_temp.ok('the job worker holds nothing and the challan is done', pg_temp.held('J1')='' AND (SELECT status='done' AND progress=100 FROM fac_documents WHERE id=:'jo'));
SELECT pg_temp.ok('good pairs carry their cost, the thread used and the job charge', (SELECT sum(qty)=11 AND sum(value)=60+290+165 FROM fac_stock WHERE place_id=pg_temp.id('G2') AND lot=:'wono3'));
SELECT pg_temp.ok('19 pairs are left and the bad one may be started again', pg_temp.accounted(:'wo3')=19 AND (SELECT sum((r->>'rejected')::numeric)=1 FROM jsonb_array_elements(fn_fac_work_order_state(pg_temp.org(),:'wo3')->'rejects') r));
SELECT pg_temp.fails('receive more than was sent', format('SELECT pg_temp.job(%L,%L,%L,%L,%L,%L,%L)','jobwork_in',:'jo','J1','G2','[]','[]','{"finishes":[{"line":1,"qty":1}]}'));
SELECT pg_temp.fails('cancel a challan that has come back', format('SELECT fn_fac_cancel_document(pg_temp.org(),NULL,%L,%L)',:'jo','x'));
SELECT pg_temp.fails('another factory receives it', format('SELECT fn_fac_post_production(pg_temp.org(%L),NULL,jsonb_build_object(%L,%L,%L,gen_random_uuid(),%L,%L),%L)','F2','parent_id',:'jo','request_key','kind','jobwork_in','[]'));
SELECT fn_fac_cancel_document(pg_temp.org(),NULL,:'ji','x') \g /dev/null
SELECT pg_temp.ok('a cancelled receipt puts everything back with the job worker', pg_temp.held('J1')='D1-BLACK 8 8@40, D1-BLACK 9 4@20, THR  4@200, THR  2@120' AND pg_temp.accounted(:'wo3')=20 AND (SELECT status='open' AND progress=0 FROM fac_documents WHERE id=:'jo'));
SELECT fn_fac_cancel_document(pg_temp.org(),NULL,:'jo','x') \g /dev/null
SELECT pg_temp.ok('a cancelled challan puts everything back in the factory', pg_temp.held('J1')='' AND (SELECT sum(value)=:before FROM fac_stock WHERE organization_id=pg_temp.org()));

-- the first stage outside: 6 pairs are promised, and do not exist until they come
SELECT id AS wo4, doc_no AS wono4 FROM pg_temp.wo(6,4) \gset
SELECT id AS jo4 FROM pg_temp.job('jobwork_out',:'wo4','J2','G1',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',6)),'[]','{"makes":true}') \gset
SELECT pg_temp.ok('promised pairs count as with the job worker', pg_temp.accounted(:'wo4')=6 AND pg_temp.held('J2')='');
SELECT pg_temp.fails('cut the same pairs in the factory as well', format('SELECT pg_temp.work(%L,%L,jsonb_build_array(pg_temp.pcs(%L,%L,%L,%L,1)))',:'wo4','G1',:'blk','G1','8',:'wono4'));
SELECT pg_temp.job('jobwork_in',:'jo4','J2','G1',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',5,'rejected',1)),jsonb_build_array(pg_temp.pcs(:'blk','G1','8',:'wono4',5)||'{"extra_cost":25}'),'{"finishes":[{"line":1,"qty":6}]}') \g /dev/null
SELECT pg_temp.ok('5 of them came, and the bad one can be cut again', pg_temp.accounted(:'wo4')=5);

-- the last stage outside finishes the work order, and a cancel opens it again
SELECT id AS jo5 FROM pg_temp.job('jobwork_out',:'wo4','J1','G3',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',5)),jsonb_build_array(pg_temp.send(:'blk','G1','J1','8',:'wono4',5))) \gset
SELECT id AS ji5 FROM pg_temp.job('jobwork_in',:'jo5','J1','G3',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',5)),
  jsonb_build_array(jsonb_build_object('item_id',:'blk','size','8','lot',:'wono4','place_id',pg_temp.id('J1'),'qty',-5),pg_temp.pcs(:'blk','STORE','8',:'wono4',5)),'{"finishes":[{"line":1,"qty":5}],"order_finishes":[{"line":1,"qty":5}]}') \gset
SELECT pg_temp.ok('pairs finished outside count for the work order', (SELECT progress=50 FROM fac_documents WHERE id=:'wo4'));
SELECT fn_fac_cancel_document(pg_temp.org(),NULL,:'ji5','x') \g /dev/null
SELECT pg_temp.ok('and no longer when that is cancelled', (SELECT progress=0 FROM fac_documents WHERE id=:'wo4') AND pg_temp.accounted(:'wo4')=5);
UPDATE fac_documents SET status='done' WHERE id=:'wo4';
SELECT pg_temp.fails('send more of a closed work order', format('SELECT pg_temp.job(%L,%L,%L,%L,%L,%L)','jobwork_out',:'wo4','J1','G1','[]','[]'));
SELECT pg_temp.job('jobwork_in',:'jo5','J1','G3',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'blk','size','8','qty',5)),
  jsonb_build_array(jsonb_build_object('item_id',:'blk','size','8','lot',:'wono4','place_id',pg_temp.id('J1'),'qty',-5),pg_temp.pcs(:'blk','STORE','8',:'wono4',5)),'{"finishes":[{"line":1,"qty":5}],"order_finishes":[{"line":1,"qty":5}]}') \g /dev/null
SELECT pg_temp.ok('but what is outside can still come back', pg_temp.held('J1')='' AND (SELECT progress=50 FROM fac_documents WHERE id=:'wo4'));

-- material alone, dyed for 5 a sq ft
SELECT id AS jo6 FROM pg_temp.job('jobwork_out',NULL,'J2',NULL,jsonb_build_array(jsonb_build_object('line',1,'item_id',pg_temp.id('DYE'),'qty',40,'rate',5)),jsonb_build_array(pg_temp.send(pg_temp.id('DYE'),'STORE','J2','',NULL,40))) \gset
SELECT pg_temp.job('jobwork_in',:'jo6','J2',NULL,'[]',jsonb_build_array(pg_temp.send(pg_temp.id('DYE'),'J2','STORE','',NULL,38)||'{"unit_charge":5}',jsonb_build_object('item_id',pg_temp.id('DYE'),'place_id',pg_temp.id('J2'),'any_lot',true,'qty',-2)),'{"finishes":[{"line":1,"qty":40}]}') \g /dev/null
SELECT pg_temp.ok('dyed leather comes back to its lot with the charge on it, 2 sq ft lost', (SELECT qty=98 AND value=98*80+38*5 AND lot='D1' FROM fac_stock WHERE item_id=pg_temp.id('DYE') AND place_id=pg_temp.id('STORE')));
SELECT pg_temp.ok('ledger still equals stock after job work', NOT EXISTS (SELECT 1 FROM (SELECT item_id,size,lot,place_id,sum(qty) q,sum(value) v FROM fac_movements GROUP BY 1,2,3,4) m FULL JOIN fac_stock s USING(item_id,size,lot,place_id) WHERE m.q IS DISTINCT FROM s.qty OR m.v IS DISTINCT FROM s.value));

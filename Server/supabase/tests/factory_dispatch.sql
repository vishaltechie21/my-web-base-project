-- Dispatch, bills, returns and reports, in a factory of its own. Two lots of one shoe:
-- 10 pairs that cost 400 and 10 that cost 500. The older ones leave first, and what
-- comes back has the cost it left with.
\pset tuples_only on
INSERT INTO users(name) VALUES('F4');
INSERT INTO fac_masters(organization_id,kind,code,name,data) VALUES(pg_temp.org('F4'),'style','S4','Oxford','{"hsn":"6403","gst_rate":12,"sizes":"8, 9"}'),(pg_temp.org('F4'),'place','PS4','Main store','{}'),
 (pg_temp.org('F4'),'stage','G4','Making','{}'),(pg_temp.org('F4'),'setting','factory','Settings','{"units":["pair"]}'),(pg_temp.org('F4'),'job_worker','J4','Salim','{"gstin":"09AAAAA1111A1Z1"}');
INSERT INTO fac_masters(organization_id,kind,code,name,unit,parent_id) VALUES(pg_temp.org('F4'),'article','O4','Oxford Tan','pair',pg_temp.id('S4','F4')),(pg_temp.org('F4'),'material','L4','Tan leather','sqft',NULL);
INSERT INTO acc_ledgers(organization_id,name,category,type) VALUES(pg_temp.org('F4'),'Agra Mart','asset','customer'),(pg_temp.org('F4'),'Hide House','liability','vendor');
SELECT pg_temp.org('F4') AS o4, pg_temp.id('O4','F4') AS shoe, pg_temp.id('PS4','F4') AS st, pg_temp.id('L4','F4') AS hide, pg_temp.id('J4','F4') AS jw,
  (SELECT id FROM acc_ledgers WHERE name='Agra Mart') AS cust, (SELECT id FROM acc_ledgers WHERE name='Hide House') AS supp \gset

CREATE OR REPLACE FUNCTION pg_temp.p4(kind text, lines jsonb, moves jsonb, more jsonb DEFAULT '{}') RETURNS fac_documents LANGUAGE sql AS $$
  SELECT fn_fac_post_document(pg_temp.org('F4'),NULL,jsonb_build_object('kind',kind,'prefix',upper(left(kind,2)),'request_key',gen_random_uuid(),'status',CASE WHEN kind LIKE '%order' THEN 'open' ELSE 'done' END,'lines',lines,
    'total_qty',(SELECT sum((l->>'qty')::numeric) FROM jsonb_array_elements(lines) l),'total_amount',(SELECT sum(((l->>'qty')::numeric+COALESCE((l->>'rejected')::numeric,0))*COALESCE((l->>'rate')::numeric,0)) FROM jsonb_array_elements(lines) l))||more, moves) $$;
CREATE OR REPLACE FUNCTION pg_temp.mv(qty numeric, more jsonb DEFAULT '{}', size text DEFAULT '8') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('item_id',pg_temp.id('O4','F4'),'size',size,'place_id',pg_temp.id('PS4','F4'),'qty',qty)||more $$;
CREATE OR REPLACE FUNCTION pg_temp.ln(line int, qty numeric, rate numeric, more jsonb DEFAULT '{}', size text DEFAULT '8') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('line',line,'item_id',pg_temp.id('O4','F4'),'size',size,'qty',qty,'rate',rate)||more $$;
CREATE OR REPLACE FUNCTION pg_temp.lots() RETURNS text LANGUAGE sql AS $$ SELECT string_agg(lot||'='||trim_scale(qty)||'@'||trim_scale(value),' ' ORDER BY lot) FROM fac_stock WHERE item_id=pg_temp.id('O4','F4') AND qty<>0 $$;
-- a bill as the server plans it: party, goods, tax, rounding
CREATE OR REPLACE FUNCTION pg_temp.bill(doc uuid, type text, goods numeric, tax numeric, more jsonb DEFAULT '{}', on_date date DEFAULT CURRENT_DATE) RETURNS fac_documents LANGUAGE sql AS $$
  SELECT fn_fac_post_bill(pg_temp.org('F4'),NULL,doc,jsonb_build_object('type',type,'date',on_date,'seen_version',(SELECT version FROM fac_documents WHERE id=doc),'bill',jsonb_build_object('total',goods+tax,'taxable',goods,'round_off',0),
    'entries',jsonb_build_array(jsonb_build_object('party',true,'dr_cr',CASE type WHEN 'sales_invoice' THEN 'DR' ELSE 'CR' END,'amount',goods+tax),
      jsonb_build_object('ledger',CASE type WHEN 'sales_invoice' THEN '["INC-FAC-SALES","Factory Sales","income","general","CR"]'::jsonb WHEN 'credit_note' THEN '["INC-FAC-RETURNS","Factory Sales Returns","income","general","DR"]' ELSE '["EXP-FAC-PURCHASES","Factory Purchases","expense","general","DR"]' END,
        'dr_cr',CASE type WHEN 'sales_invoice' THEN 'CR' ELSE 'DR' END,'amount',goods,'item_name','Oxford Tan','quantity',1,'rate',goods,'hsn_sac_code','6403','gst_rate',5),
      jsonb_build_object('ledger',CASE type WHEN 'purchase_invoice' THEN '["AST-GST-IGST","Input IGST","asset","tax","DR"]'::jsonb ELSE '["LIA-GST-IGST","Output IGST","liability","tax","CR"]' END,'dr_cr',CASE type WHEN 'sales_invoice' THEN 'CR' ELSE 'DR' END,'amount',tax)))||more) $$;
CREATE OR REPLACE FUNCTION pg_temp.b4(c text) RETURNS numeric LANGUAGE sql AS $$ SELECT COALESCE(sum(CASE l.dr_cr WHEN 'DR' THEN l.amount ELSE -l.amount END),0) FROM acc_voucher_lines l JOIN acc_vouchers v ON v.id=l.voucher_id AND NOT v.is_cancelled JOIN acc_ledgers a ON a.id=l.ledger_id WHERE a.organization_id=pg_temp.org('F4') AND (a.code=c OR a.name=c) $$;

SELECT pg_temp.p4('product_count','[]',jsonb_build_array(pg_temp.mv(10,'{"lot":"A","unit_cost":400}')),'{"doc_date":"2026-12-01"}'), pg_temp.p4('product_count','[]',jsonb_build_array(pg_temp.mv(10,'{"lot":"B","unit_cost":500}')),'{"doc_date":"2026-12-02"}') \g /dev/null
SELECT id AS so FROM pg_temp.p4('sales_order',jsonb_build_array(pg_temp.ln(1,15,900),pg_temp.ln(2,5,900,'{}','9')),'[]',jsonb_build_object('party_ledger_id',:'cust')) \gset
SELECT id AS dc, doc_no AS dcno FROM pg_temp.p4('dispatch',jsonb_build_array(pg_temp.ln(1,12,900,'{"parent_line":1}')),jsonb_build_array(pg_temp.mv(-12,'{"any_lot":true}')),jsonb_build_object('party_ledger_id',:'cust','parent_id',:'so','finishes','[{"line":1,"qty":12}]'::jsonb)) \gset
SELECT pg_temp.ok('the oldest pairs leave first', pg_temp.lots()='B=8@4000');
SELECT pg_temp.ok('the order is 60% sent and stays open', (SELECT progress=60 AND status='open' FROM fac_documents WHERE id=:'so'));
SELECT pg_temp.fails('send more than was ordered', format($q$SELECT pg_temp.p4('dispatch',jsonb_build_array(pg_temp.ln(1,4,900)),jsonb_build_array(pg_temp.mv(-4,'{"any_lot":true}')),jsonb_build_object('parent_id',%L,'finishes','[{"line":1,"qty":4}]'::jsonb))$q$,:'so'));
SELECT pg_temp.fails('send more than there is', $q$SELECT pg_temp.p4('dispatch',jsonb_build_array(pg_temp.ln(1,9,900)),jsonb_build_array(pg_temp.mv(-9,'{"any_lot":true}')))$q$);
SELECT pg_temp.ok('it is listed as not billed', (SELECT (r->'counts'->>'unbilled')::int=1 AND r->'data'->0->>'doc_no'=:'dcno' FROM fn_fac_document_list(:'o4','dispatch',NULL,'unbilled',NULL,25,0) r));
SELECT pg_temp.ok('the page has what a bill needs, and no costs', (SELECT p->'party_details'->>'name'='Agra Mart' AND (p->'gst_rates'->>:'shoe')::int=12 AND p->'items'->:'shoe'->>'hsn'='6403' AND p->'bill'='null' AND p->'movements'='[]' FROM fn_fac_document_page(:'o4','dispatch',:'dc') p));
SELECT pg_temp.ok('another company does not find it', fn_fac_document_page(pg_temp.org('F2'),'dispatch',:'dc') IS NULL);

-- the bill, a step of its own
SELECT pg_temp.fails('a bill that does not balance', format($q$SELECT pg_temp.bill(%L,'sales_invoice',10800,540,'{"entries":[{"party":true,"dr_cr":"DR","amount":5},{"ledger":["INC-FAC-SALES","Factory Sales","income","general","CR"],"dr_cr":"CR","amount":4}]}')$q$,:'dc'));
SELECT pg_temp.ok('the goods stay sent and the paper stays not billed', pg_temp.lots()='B=8@4000' AND (SELECT voucher_id IS NULL FROM fac_documents WHERE id=:'dc'));
SELECT pg_temp.fails('a credit note for a dispatch', format($q$SELECT pg_temp.bill(%L,'credit_note',10800,540)$q$,:'dc'));
SELECT pg_temp.fails('a bill from an old screen', format($q$SELECT pg_temp.bill(%L,'sales_invoice',10800,540,'{"seen_version":99}')$q$,:'dc'));
INSERT INTO acc_configurations(organization_id,category,config_key,config_value) VALUES(:'o4','period_lock','global','{"locked_until":"2026-11-30"}');
SELECT pg_temp.fails('a bill in a month Accounts has locked', format($q$SELECT pg_temp.bill(%L,'sales_invoice',10800,540,'{}','2026-11-20')$q$,:'dc'));
SELECT voucher_id AS inv FROM pg_temp.bill(:'dc','sales_invoice',10800,540,'{"bill":{"total":11340,"round_off":0,"discount_percent":10}}') \gset
SELECT pg_temp.bill(:'dc','sales_invoice',10800,540) \g /dev/null
SELECT pg_temp.ok('made twice, it is there once', (SELECT count(*)=1 FROM acc_vouchers WHERE organization_id=:'o4') AND pg_temp.b4('Agra Mart')=11340 AND pg_temp.b4('INC-FAC-SALES')=-10800 AND pg_temp.b4('LIA-GST-IGST')=-540);
SELECT pg_temp.ok('its number is at most 16 characters and it is owed until paid', (SELECT length(voucher_no)<=16 AND EXISTS(SELECT 1 FROM acc_bill_allocations WHERE voucher_id=v.id AND ref_type='new_ref' AND ref_no=v.voucher_no AND dr_cr='DR' AND allocated_amount=11340) FROM acc_vouchers v WHERE id=:'inv'));
SELECT pg_temp.ok('the list shows its number and it can be searched', (SELECT r->'data'->0->>'voucher_no' LIKE 'SI-%' AND (r->'counts'->>'unbilled')::int=0 FROM fn_fac_document_list(:'o4','dispatch','SI-2',NULL,NULL,25,0) r));
SELECT pg_temp.fails('cancel a dispatch that is billed', format('SELECT fn_fac_cancel_document(%L,NULL,%L,%L)',:'o4',:'dc','x'));

-- 5 come back: 4 good and 1 damaged
SELECT id AS sr FROM pg_temp.p4('sales_return',jsonb_build_array(pg_temp.ln(1,4,900,'{"rejected":1,"parent_line":1}')),jsonb_build_array(pg_temp.mv(4,jsonb_build_object('return_of',:'dc'))),jsonb_build_object('party_ledger_id',:'cust','parent_id',:'dc','finishes','[{"line":1,"qty":5}]'::jsonb)) \gset
SELECT pg_temp.ok('the last ones out come back first, at their own cost', pg_temp.lots()='A=2@800 B=10@5000');
SELECT pg_temp.ok('the dispatch knows what came back and stays done; the order is as before', (SELECT status='done' AND (lines->0->>'done')::int=5 FROM fac_documents WHERE id=:'dc') AND (SELECT progress=60 FROM fac_documents WHERE id=:'so'));
SELECT pg_temp.fails('more comes back than was sent', format($q$SELECT pg_temp.p4('sales_return','[]',jsonb_build_array(pg_temp.mv(8,jsonb_build_object('return_of',%L::text))),jsonb_build_object('parent_id',%L,'finishes','[{"line":1,"qty":8}]'::jsonb))$q$,:'dc',:'dc'));
SELECT pg_temp.ok('the return knows the bill it goes against', (SELECT p->'against'->>'voucher_id'=:'inv' FROM fn_fac_document_page(:'o4','sales_return',:'sr') p));
SELECT pg_temp.fails('a credit note against another bill', format($q$SELECT pg_temp.bill(%L,'credit_note',4500,225,'{"against_voucher_id":"%s"}')$q$,:'sr',:'sr'));
SELECT pg_temp.bill(:'sr','credit_note',4500,225,jsonb_build_object('against_voucher_id',:'inv')) \g /dev/null
SELECT pg_temp.ok('the credit note lowers what is owed', pg_temp.b4('Agra Mart')=6615 AND pg_temp.b4('LIA-GST-IGST')=-315 AND pg_temp.b4('INC-FAC-RETURNS')=4500
  AND (SELECT ref_no=(SELECT voucher_no FROM acc_vouchers WHERE id=:'inv') FROM acc_bill_allocations WHERE organization_id=:'o4' AND ref_type='agst_ref'));
SELECT pg_temp.fails('cancel a bill that has a credit note', format('SELECT fn_fac_cancel_bill(%L,NULL,%L,%L)',:'o4',:'dc','x'));

-- what it earned: 11 pairs were paid for less 4 that are back = 7 sold; 12 left the store and 4 are back
SELECT fn_fac_costs(:'o4',CURRENT_DATE-60,CURRENT_DATE+1) AS c \gset
SELECT pg_temp.ok('sales less returns and discount, and the cost of what is really gone', (SELECT (s->>'qty')::numeric=7 AND (s->>'sales')::numeric=5670 AND (s->>'cost')::numeric=3200 FROM jsonb_array_elements(:'c'::jsonb->'sold') s));
SELECT pg_temp.ok('the vouchers for the CA balance', (SELECT count(*)=2 AND bool_and((SELECT sum(CASE e->>'dr_cr' WHEN 'DR' THEN (e->>'amount')::numeric ELSE -(e->>'amount')::numeric END)=0 FROM jsonb_array_elements(v->'entries') e)) FROM jsonb_array_elements(fn_fac_trade_vouchers(:'o4',CURRENT_DATE-60,CURRENT_DATE+1)) v));

-- everything can be taken back, last first
SELECT fn_fac_cancel_bill(:'o4',NULL,:'sr','wrong') \g /dev/null
SELECT fn_fac_cancel_document(:'o4',NULL,:'sr','wrong') \g /dev/null
SELECT fn_fac_cancel_bill(:'o4',NULL,:'dc','wrong price') \g /dev/null
SELECT pg_temp.ok('a cancelled bill owes nothing, and the paper can be billed again', pg_temp.b4('Agra Mart')=0 AND (SELECT p->'bill'='null' FROM fn_fac_document_page(:'o4','dispatch',:'dc') p));
SELECT pg_temp.bill(:'dc','sales_invoice',10000,500) \g /dev/null
SELECT pg_temp.ok('the new bill has a new number, and the old one is still listed', (SELECT count(DISTINCT v->>'no')=2 AND count(*) FILTER (WHERE (v->>'is_cancelled')::boolean)=1 FROM jsonb_array_elements(fn_fac_trade_vouchers(:'o4',CURRENT_DATE-60,CURRENT_DATE+1)) v WHERE v->>'type'='sales_invoice'));
SELECT fn_fac_cancel_bill(:'o4',NULL,:'dc','again') \g /dev/null
SELECT fn_fac_cancel_document(:'o4',NULL,:'dc','not sent') \g /dev/null
SELECT pg_temp.ok('a cancelled dispatch puts every pair back where it was', pg_temp.lots()='A=10@4000 B=10@5000' AND (SELECT progress=0 AND status='open' FROM fac_documents WHERE id=:'so'));
SELECT pg_temp.fails('a bill for a cancelled dispatch', format($q$SELECT pg_temp.bill(%L,'sales_invoice',10800,540)$q$,:'dc'));

-- counting all lots together. Lot A was emptied and came back today, so B is the older one now
SELECT pg_temp.p4('product_count','[]',jsonb_build_array(jsonb_build_object('item_id',:'shoe','size','8','place_id',:'st','set_qty',7,'any_lot',true))) \g /dev/null
SELECT pg_temp.ok('what is missing leaves the oldest lot', pg_temp.lots()='A=7@2800');
SELECT pg_temp.p4('product_count','[]',jsonb_build_array(jsonb_build_object('item_id',:'shoe','size','8','place_id',:'st','set_qty',9,'any_lot',true))) \g /dev/null
SELECT pg_temp.ok('what is found is valued like the rest', pg_temp.lots()='=2@800 A=7@2800');
SELECT pg_temp.p4('product_count','[]',jsonb_build_array(jsonb_build_object('item_id',:'shoe','size','8','place_id',:'st','set_qty',9,'any_lot',true))) \g /dev/null
SELECT pg_temp.ok('the right count changes nothing', pg_temp.lots()='=2@800 A=7@2800');
SELECT pg_temp.ok('products in the store, all lots together', (SELECT jsonb_array_length(s)=1 AND (s->0->>'qty')::numeric=9 AND s->0->>'sizes'='8, 9' FROM fn_fac_place_stock(:'o4',:'st','article') s) AND fn_fac_place_stock(:'o4',:'st','material')='[]');

-- a whole order closes itself when everything is sent
SELECT id AS so2 FROM pg_temp.p4('sales_order',jsonb_build_array(pg_temp.ln(1,3,900)),'[]') \gset
SELECT pg_temp.p4('dispatch',jsonb_build_array(pg_temp.ln(1,3,0)),jsonb_build_array(pg_temp.mv(-3,'{"any_lot":true}')),jsonb_build_object('parent_id',:'so2','finishes','[{"line":1,"qty":3}]'::jsonb)) \g /dev/null
SELECT pg_temp.ok('an order closes when all of it is sent', (SELECT status='done' FROM fac_documents WHERE id=:'so2'));
SELECT pg_temp.ok('a free dispatch does not wait for a bill', (SELECT (r->'counts'->>'unbilled')::int=0 FROM fn_fac_document_list(:'o4','dispatch',NULL,NULL,NULL,25,0) r));

-- the bills of suppliers and job workers
SELECT id AS grn FROM pg_temp.p4('goods_receipt',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'hide','qty',10,'rate',90)),jsonb_build_array(jsonb_build_object('item_id',:'hide','place_id',:'st','qty',10,'unit_cost',90)),jsonb_build_object('party_ledger_id',:'supp')) \gset
SELECT id AS grn2 FROM pg_temp.p4('goods_receipt',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'hide','qty',1,'rate',90)),'[]',jsonb_build_object('party_ledger_id',:'supp')) \gset
SELECT pg_temp.bill(:'grn','purchase_invoice',900,45,'{"reference_no":"HH/7"}') \g /dev/null
SELECT pg_temp.ok('the supplier is owed the bill with GST', pg_temp.b4('Hide House')=-945 AND pg_temp.b4('AST-GST-IGST')=45);
SELECT pg_temp.fails('the same supplier bill twice', format($q$SELECT pg_temp.bill(%L,'purchase_invoice',90,4,'{"reference_no":"hh/7"}')$q$,:'grn2'));
SELECT id AS ji FROM pg_temp.p4('jobwork_in',jsonb_build_array(pg_temp.ln(1,10,15)),'[]',jsonb_build_object('data',jsonb_build_object('job_worker_id',:'jw'))) \gset
SELECT pg_temp.bill(:'ji','purchase_invoice',150,8,'{"reference_no":"S-1"}') \g /dev/null
SELECT pg_temp.ok('a job worker gets a ledger with their first bill', pg_temp.b4('Salim')=-158 AND (SELECT party_ledger_id IS NOT NULL FROM fac_masters WHERE id=:'jw') AND (SELECT gstin='09AAAAA1111A1Z1' AND type='vendor' FROM acc_ledgers WHERE organization_id=:'o4' AND name='Salim'));

-- customers, the dashboard and what is made
SELECT pg_temp.ok('the details of a customer are saved', (SELECT p->>'state_code'='07' AND p->>'address'='Delhi 6' AND NOT p ? 'gstin' FROM fn_fac_save_party(:'o4',:'cust','customer','{"state_code":"07","address":"Delhi 6"}') p));
SELECT pg_temp.fails('change a customer of another company', format($q$SELECT fn_fac_save_party(%L,%L,'customer','{}')$q$,pg_temp.org('F2'),:'cust'));
SELECT pg_temp.ok('the forms get the details', (SELECT c->>'state_code'='07' FROM jsonb_array_elements(fn_fac_setup(:'o4')->'customers') c));
SELECT pg_temp.ok('the dashboard shows open orders without prices', (SELECT (b->'sales'->>'open')::int=1 AND b->'open_sales'->0->>'party'='Agra Mart' AND NOT b->'open_sales'->0 ? 'total_amount' AND (b->>'to_bill')::int=0 FROM fn_fac_dashboard(:'o4') b));
SELECT id AS w4, doc_no AS w4no FROM pg_temp.p4('work_order',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'shoe','size','8','qty',4)),'[]',jsonb_build_object('data',jsonb_build_object('article_id',:'shoe','articles','Oxford Tan','place_id',:'st'))) \gset
SELECT fn_fac_post_production(:'o4',NULL,jsonb_build_object('kind','production','prefix','PR','request_key',gen_random_uuid(),'parent_id',:'w4','lines',jsonb_build_array(jsonb_build_object('line',1,'item_id',:'shoe','size','8','qty',4,'rejected',1)),'finishes','[{"line":1,"qty":4}]'::jsonb),
  jsonb_build_array(jsonb_build_object('item_id',:'hide','place_id',:'st','qty',-10,'any_lot',true),pg_temp.mv(4,jsonb_build_object('lot',:'w4no','absorb',true,'pay_amount',100)))) \g /dev/null
SELECT pg_temp.ok('cost of a work order: 900 material and 100 wages make 4 pairs of 250', (SELECT m->>'doc_no'=:'w4no' AND (m->>'finished')::numeric=4 AND (m->>'finished_cost')::numeric=1000 AND (m->>'material')::numeric=900 AND (m->>'wages')::numeric=100 AND (m->>'rejected')::numeric=1 AND (m->>'job_work')::numeric=0
  FROM jsonb_array_elements(fn_fac_costs(:'o4',CURRENT_DATE,CURRENT_DATE)->'made') m));
SELECT pg_temp.ok('stock is still the sum of its movements', NOT EXISTS (SELECT 1 FROM fac_stock s WHERE s.organization_id=:'o4' AND s.qty||'@'||s.value IS DISTINCT FROM (SELECT sum(m.qty)||'@'||sum(m.value) FROM fac_movements m WHERE m.item_id=s.item_id AND m.size=s.size AND m.lot=s.lot AND m.place_id=s.place_id)));

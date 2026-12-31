-- Wage checks, in a factory of its own. One week: Asha by the pair, Bina by the day,
-- Chand on salary, Devi with a login but no salary. Each must be paid once, never twice.
\pset tuples_only on
INSERT INTO users(name) VALUES('F3');
INSERT INTO users(name,organization_id) SELECT n,pg_temp.org('F3') FROM (VALUES('Chand'),('Devi')) v(n);
INSERT INTO fac_masters(organization_id,kind,code,name,unit,data) SELECT pg_temp.org('F3'),k,c,n,u,d::jsonb FROM (VALUES
 ('article','F3A','Loafer','pair','{}'),('stage','F3S','Stitching',NULL,'{}'),('setting','factory','Settings',NULL,'{"units":["pair"]}'),
 ('worker','WA','Asha',NULL,'{}'),('worker','WB','Bina',NULL,'{"day_rate":400}'),('worker','WC','Chand',NULL,'{}'),('worker','WD','Devi',NULL,'{}'),('worker','WE','Idle',NULL,'{}')) v(k,c,n,u,d);
SELECT fn_fac_save_master(pg_temp.org('F3'),'worker',jsonb_build_object('user_id',(SELECT id FROM users WHERE name='Chand')),'W',pg_temp.id('WC','F3'),1) \g /dev/null
SELECT fn_fac_save_master(pg_temp.org('F3'),'worker',jsonb_build_object('user_id',(SELECT id FROM users WHERE name='Devi')),'W',pg_temp.id('WD','F3'),1) \g /dev/null
SELECT pg_temp.fails('two workers with one login', format($q$SELECT fn_fac_save_master(pg_temp.org('F3'),'worker','{"user_id":"%s"}','W',%L,1)$q$,(SELECT id FROM users WHERE name='Chand'),pg_temp.id('WA','F3')));
SELECT pg_temp.fails('link to somebody of another company', format($q$SELECT fn_fac_save_master(pg_temp.org('F3'),'worker','{"user_id":"%s"}','W',%L,1)$q$,pg_temp.org('F2'),pg_temp.id('WA','F3')));
WITH s AS (INSERT INTO salary_structures(organization_id,name) VALUES(pg_temp.org('F3'),'Floor') RETURNING id)
INSERT INTO employee_salary_assignments(organization_id,employee_id,structure_id,ctc_annual,effective_from) SELECT pg_temp.org('F3'),(SELECT id FROM users WHERE name='Chand'),id,120000,'2026-01-01' FROM s;
INSERT INTO acc_ledgers(organization_id,name,code,category,type) VALUES(pg_temp.org('F3'),'Petty Cash','AST-CASH-01','asset','cash');

CREATE OR REPLACE FUNCTION pg_temp.did(w text, d date, qty int, pay numeric) RETURNS uuid LANGUAGE sql AS $$
  SELECT (fn_fac_post_document(pg_temp.org('F3'),NULL,jsonb_build_object('kind','production','prefix','PR','request_key',gen_random_uuid(),'doc_date',d,'data',jsonb_build_object('stage','Stitching','order_no','WO-9')),
    jsonb_build_array(jsonb_build_object('item_id',pg_temp.id('F3A','F3'),'place_id',pg_temp.id('F3S','F3'),'qty',qty,'absorb',true,'worker_id',pg_temp.id(w,'F3'),'pay_amount',pay)))).id $$;
CREATE OR REPLACE FUNCTION pg_temp.shut(d date, l jsonb, k uuid DEFAULT gen_random_uuid(), acc text DEFAULT 'AST-CASH-01') RETURNS fac_documents LANGUAGE sql AS $$
  SELECT fn_fac_close_wages(pg_temp.org('F3'),NULL,jsonb_build_object('request_key',k,'prefix','WS','doc_date',d,'account_id',(SELECT id FROM acc_ledgers WHERE organization_id=pg_temp.org('F3') AND code=acc)),
    (SELECT jsonb_agg((x-'w')||jsonb_build_object('worker_id',pg_temp.id(x->>'w','F3'))) FROM jsonb_array_elements(l) x)) $$;
CREATE OR REPLACE FUNCTION pg_temp.paid(w text, d date DEFAULT NULL) RETURNS numeric LANGUAGE sql AS $$
  SELECT (x->>'piece_pay')::numeric FROM jsonb_array_elements(fn_fac_wages(pg_temp.org('F3'),d)->'workers') x WHERE x->>'code'=w $$;
CREATE OR REPLACE FUNCTION pg_temp.bal(c text) RETURNS numeric LANGUAGE sql AS $$ SELECT COALESCE(sum(CASE l.dr_cr WHEN 'DR' THEN l.amount ELSE -l.amount END),0) FROM acc_voucher_lines l JOIN acc_vouchers v ON v.id=l.voucher_id AND NOT v.is_cancelled JOIN acc_ledgers a ON a.id=l.ledger_id WHERE a.organization_id=pg_temp.org('F3') AND a.code=c $$;

SELECT pg_temp.did('WA','2026-11-02',50,1000), pg_temp.did('WA','2026-11-05',20,400), pg_temp.did('WC','2026-11-03',30,600), pg_temp.did('WD','2026-11-04',10,200) \g /dev/null
SELECT pg_temp.did('WA','2026-11-06',5,100) AS wrong \gset
SELECT fn_fac_cancel_document(pg_temp.org('F3'),NULL,:'wrong','typed twice') \g /dev/null
SELECT pg_temp.did('WA','2026-11-09',10,200) \g /dev/null
SELECT fn_fac_wages(pg_temp.org('F3'),'2026-11-08') AS w \gset
SELECT pg_temp.ok('the week starts with the first entry, and a cancelled one is not in it', :'w'::jsonb->>'from'='2026-11-02' AND jsonb_array_length(:'w'::jsonb->'work')=4 AND pg_temp.paid('WA','2026-11-08')=1400);
SELECT pg_temp.ok('who is on salary, and who has a login only', (SELECT string_agg((x->>'code')||COALESCE(x->>'salary_month','-')||(x->>'has_login'),' ' ORDER BY x->>'code')='WA-false WB-false WC2026-11-01true WD-true WE-false' FROM jsonb_array_elements(:'w'::jsonb->'workers') x));
\set week '[{"w":"WA","seen_pay":1400,"deduction":300,"note":"advance of 1 Nov"},{"w":"WB","days":6},{"w":"WC","seen_pay":600,"extra":50,"deduction":100},{"w":"WD","seen_pay":200}]'
SELECT pg_temp.fails('work was added while the sheet was open', format('SELECT pg_temp.shut(%L,%L)','2026-11-08',replace(:'week','1400','1300')));
SELECT pg_temp.fails('somebody with work is left out', format('SELECT pg_temp.shut(%L,%L)','2026-11-08','[{"w":"WA","seen_pay":1400}]'));
SELECT pg_temp.fails('take back more than was earned', format('SELECT pg_temp.shut(%L,%L)','2026-11-08',replace(:'week','300','1401')));
SELECT pg_temp.fails('days for somebody without a daily wage', format('SELECT pg_temp.shut(%L,%L)','2026-11-08',replace(:'week','"extra":50','"days":2')));
SELECT pg_temp.ok('a refused sheet leaves nothing behind', (SELECT count(*)=0 FROM payroll_adjustments) AND NOT EXISTS (SELECT 1 FROM fac_documents WHERE kind='wage_sheet') AND pg_temp.bal('AST-CASH-01')=0);

SELECT gen_random_uuid() AS k \gset
SELECT id AS ws FROM pg_temp.shut('2026-11-08',:'week',:'k') \gset
SELECT pg_temp.ok('closing twice with one form is one sheet', (SELECT id=:'ws' FROM pg_temp.shut('2026-11-08',:'week',:'k')) AND (SELECT count(*)=1 FROM fac_documents WHERE kind='wage_sheet'));
SELECT pg_temp.ok('the sheet adds up: 1100 + 2400 + 550 + 200', (SELECT total_amount=4250 AND total_qty=110 AND jsonb_array_length(lines)=4 AND (data->>'paid_now')::numeric=3700 FROM fac_documents WHERE id=:'ws'));
SELECT pg_temp.ok('cash pays 3700, wages cost 4000, 300 of advance comes back', pg_temp.bal('AST-CASH-01')=-3700 AND pg_temp.bal('EXP-SAL-01')=4000 AND pg_temp.bal('AST-EMP-ADV')=-300);
SELECT pg_temp.ok('only the one on salary goes to payroll: 650 earned, 100 taken back', (SELECT string_agg(type||trim_scale(amount)||status||month||year,',' ORDER BY amount)='deduction100pending112026,earning650pending112026' FROM payroll_adjustments));
SELECT pg_temp.ok('the sheet can show the work behind it', (SELECT jsonb_array_length(d->'work')=4 AND d->>'voucher_no' IS NOT NULL FROM fn_fac_document_get(pg_temp.org('F3'),'wage_sheet',:'ws') d));
SELECT pg_temp.fails('work dated inside the closed week', 'SELECT pg_temp.did(''WA'',''2026-11-08'',1,20)');
SELECT pg_temp.fails('close the same week again', format('SELECT pg_temp.shut(%L,%L)','2026-11-08','[]'));
SELECT pg_temp.ok('the next period starts the day after, as long as the last', (SELECT w->>'from'='2026-11-09' AND w->>'to'='2026-11-15' FROM fn_fac_wages(pg_temp.org('F3'),NULL) w) AND pg_temp.paid('WA')=200);
SELECT pg_temp.ok('not on the shared dashboard', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(fn_fac_board(pg_temp.org('F3'))->'recent') r WHERE r->>'kind'='wage_sheet'));

-- the next week is paid later, and November is already calculated by then
INSERT INTO payroll_runs(organization_id,month,year,status) VALUES(pg_temp.org('F3'),11,2026,'calculated');
SELECT pg_temp.did('WC','2026-11-10',5,100) \g /dev/null
SELECT id AS ws2 FROM pg_temp.shut('2026-11-15','[{"w":"WA","seen_pay":200},{"w":"WC","seen_pay":100}]',gen_random_uuid(),'none') \gset
SELECT pg_temp.ok('wages miss a calculated salary and go to the next one', (SELECT month=12 AND amount=100 FROM payroll_adjustments ORDER BY created_at DESC LIMIT 1));
SELECT pg_temp.ok('not paid yet is owed', pg_temp.bal('LIA-SAL-PAY')=-200 AND pg_temp.bal('AST-CASH-01')=-3700);
SELECT pg_temp.fails('cancel a week that is not the last', format('SELECT fn_fac_cancel_document(pg_temp.org(%L),NULL,%L,%L)','F3',:'ws','x'));
SELECT fn_fac_cancel_document(pg_temp.org('F3'),NULL,:'ws2','x') \g /dev/null
SELECT pg_temp.ok('cancelling the last week takes all of it back', pg_temp.bal('LIA-SAL-PAY')=0 AND (SELECT status='cancelled' FROM payroll_adjustments WHERE month=12) AND pg_temp.paid('WA')=200 AND (SELECT data->>'wages_closed_until'='2026-11-08' FROM fac_masters WHERE id=pg_temp.id('factory','F3')));
SELECT pg_temp.fails('cancel a week that a salary already includes', format('SELECT fn_fac_cancel_document(pg_temp.org(%L),NULL,%L,%L)','F3',:'ws','x'));
UPDATE payroll_runs SET status='draft' WHERE organization_id=pg_temp.org('F3');
SELECT fn_fac_cancel_document(pg_temp.org('F3'),NULL,:'ws','x') \g /dev/null
SELECT pg_temp.ok('with no week closed, everything is open again', pg_temp.bal('AST-CASH-01')=0 AND pg_temp.bal('EXP-SAL-01')=0 AND (SELECT NOT data ? 'wages_closed_until' FROM fac_masters WHERE id=pg_temp.id('factory','F3')) AND pg_temp.paid('WA')=1600);

-- a rejected salary is no salary; a locked period in Accounts stops the sheet, all of it
INSERT INTO payroll_audit_log(organization_id,entity,entity_id,action) SELECT pg_temp.org('F3'),'employee_salary_assignment',id,'ASSIGNMENT_REJECTED' FROM employee_salary_assignments;
SELECT pg_temp.ok('a rejected salary is not used', fn_fac_salary_month(pg_temp.org('F3'),(SELECT id FROM users WHERE name='Chand'),'2026-11-08') IS NULL);
INSERT INTO acc_configurations(organization_id,category,config_key,config_value) VALUES(pg_temp.org('F3'),'period_lock','global','{"locked_until":"2026-11-30"}');
SELECT pg_temp.fails('Accounts has locked the period', format('SELECT pg_temp.shut(%L,%L)','2026-11-08',:'week'));
SELECT pg_temp.ok('and nothing is closed', (SELECT NOT data ? 'wages_closed_until' FROM fac_masters WHERE id=pg_temp.id('factory','F3')) AND (SELECT count(*)=0 FROM payroll_adjustments WHERE status='pending'));
SELECT pg_temp.ok('the browser may call none of it either', NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE 'fn\_fac\_%' AND (has_function_privilege('anon',oid,'execute') OR has_function_privilege('authenticated',oid,'execute'))));
SELECT pg_temp.ok('another factory sees no wages', jsonb_array_length(fn_fac_wages(pg_temp.org('F2'),NULL)->'work')=0 AND fn_fac_document_get(pg_temp.org('F2'),'wage_sheet',:'ws') IS NULL);

-- 111: wages. A wage sheet closes a period: it adds up the piece work already entered,
-- takes daily wages, extras and advances, and pays each worker once. No new tables.
-- Uses the salary tables of 096 and the voucher functions of 099. Run after 110.
-- Safe to run more than once.

-- As in 107, and a worker can be linked to the login of an employee.
CREATE OR REPLACE FUNCTION public.fn_fac_save_master(
  p_org uuid, p_kind text, p_row jsonb, p_prefix text DEFAULT 'M', p_id uuid DEFAULT NULL, p_version integer DEFAULT NULL
) RETURNS public.fac_masters LANGUAGE plpgsql AS $$
DECLARE v_old public.fac_masters; v_new public.fac_masters; v_code text := NULLIF(btrim(p_row->>'code'), ''); v_next bigint;
BEGIN
  IF p_id IS NOT NULL THEN
    SELECT * INTO v_old FROM public.fac_masters WHERE id = p_id AND organization_id = p_org AND kind = p_kind FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Record not found' USING ERRCODE = 'P0002'; END IF;
    IF v_old.version IS DISTINCT FROM p_version THEN
      RAISE EXCEPTION 'Someone else changed this. Open it again.' USING ERRCODE = 'P0001';
    END IF;
    IF p_row ? 'unit' AND p_row->>'unit' IS DISTINCT FROM v_old.unit
       AND EXISTS (SELECT 1 FROM public.fac_movements WHERE organization_id = p_org AND item_id = p_id) THEN
      RAISE EXCEPTION 'The unit cannot change after stock has moved' USING ERRCODE = 'P0001';
    END IF;
    IF (p_row->>'is_active')::boolean IS FALSE
       AND EXISTS (SELECT 1 FROM public.fac_stock WHERE organization_id = p_org AND qty > 0 AND p_id IN (item_id, place_id)) THEN
      RAISE EXCEPTION '% still has stock', v_old.name USING ERRCODE = 'P0001';
    END IF;
  ELSIF v_code IS NULL THEN
    LOOP
      INSERT INTO public.acc_counters AS c (organization_id, voucher_type, financial_year, last_value)
      VALUES (p_org, 'fac_' || p_kind, 'code', 1)
      ON CONFLICT (organization_id, voucher_type, financial_year)
      DO UPDATE SET last_value = c.last_value + 1, updated_at = now() RETURNING last_value INTO v_next;
      v_code := p_prefix || '-' || lpad(v_next::text, GREATEST(4, length(v_next::text)), '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.fac_masters WHERE organization_id = p_org AND kind = p_kind AND code = v_code);
    END LOOP;
  END IF;

  IF p_row->>'user_id' IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = (p_row->>'user_id')::uuid AND organization_id = p_org) THEN
      RAISE EXCEPTION 'Choose an employee of this company' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.fac_masters WHERE organization_id = p_org AND user_id = (p_row->>'user_id')::uuid AND id IS DISTINCT FROM p_id) THEN
      RAISE EXCEPTION 'This employee is already linked to %', (SELECT name FROM public.fac_masters
        WHERE organization_id = p_org AND user_id = (p_row->>'user_id')::uuid AND id IS DISTINCT FROM p_id LIMIT 1) USING ERRCODE = 'P0001';
    END IF;
  END IF;

  BEGIN
    IF p_id IS NULL THEN
      INSERT INTO public.fac_masters (organization_id, kind, code, name, unit, reorder_level, user_id, data)
      VALUES (p_org, p_kind, v_code, btrim(p_row->>'name'), p_row->>'unit', COALESCE((p_row->>'reorder_level')::numeric, 0),
        (p_row->>'user_id')::uuid, jsonb_strip_nulls(COALESCE(p_row->'data', '{}'))) RETURNING * INTO v_new;
    ELSE
      UPDATE public.fac_masters SET
        code = COALESCE(v_code, code), name = COALESCE(NULLIF(btrim(p_row->>'name'), ''), name),
        unit = CASE WHEN p_row ? 'unit' THEN p_row->>'unit' ELSE unit END,
        user_id = CASE WHEN p_row ? 'user_id' THEN (p_row->>'user_id')::uuid ELSE user_id END,
        reorder_level = COALESCE((p_row->>'reorder_level')::numeric, reorder_level),
        data = jsonb_strip_nulls(data || COALESCE(p_row->'data', '{}')), is_active = COALESCE((p_row->>'is_active')::boolean, is_active),
        version = version + 1, updated_at = now()
      WHERE id = p_id RETURNING * INTO v_new;
    END IF;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'The code % is already used', v_code USING ERRCODE = 'P0001';
  END;
  RETURN v_new;
END $$;

-- Piece work after one date and up to another: one row for each entry of each worker.
-- A cancelled entry adds up to nothing, so it is not there.
CREATE OR REPLACE FUNCTION public.fn_fac_wage_work(p_org uuid, p_after date, p_to date)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(jsonb_agg(to_jsonb(w) ORDER BY w.date, w.doc_no), '[]') FROM (
    SELECT v.worker_id, d.id AS document_id, d.kind, d.doc_no, v.moved_on AS date, d.data->>'order_no' AS order_no,
      d.data->>'articles' AS article, d.data->>'stage' AS stage, sum(v.qty) AS pieces, sum(v.pay_amount) AS pay
    FROM public.fac_movements v JOIN public.fac_documents d ON d.id = v.document_id
    WHERE v.organization_id = p_org AND v.worker_id IS NOT NULL AND v.moved_on <= p_to AND (p_after IS NULL OR v.moved_on > p_after)
    GROUP BY v.worker_id, d.id, v.moved_on HAVING sum(v.qty) <> 0 OR sum(v.pay_amount) <> 0) w;
$$;

-- The first month, from the one of p_date on, whose salary can still take this person's wages.
-- NULL when there is none, and then the wages are paid from cash or bank instead:
--   a salary run leaves out everybody without a salary, so their wages would never be paid
--   a run that is already calculated does not count what is added to its month afterwards
CREATE OR REPLACE FUNCTION public.fn_fac_salary_month(p_org uuid, p_user uuid, p_date date)
RETURNS date LANGUAGE sql STABLE AS $$
  SELECT m::date FROM generate_series(date_trunc('month', p_date), date_trunc('month', p_date) + interval '6 months', interval '1 month') m
  WHERE EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user AND u.organization_id = p_org AND u.status::text = 'active')
    AND NOT EXISTS (SELECT 1 FROM public.payroll_runs r WHERE r.organization_id = p_org AND r.status <> 'draft'
      AND r.year = extract(year FROM m) AND r.month = extract(month FROM m))
    AND EXISTS (SELECT 1 FROM public.employee_salary_assignments a WHERE a.organization_id = p_org AND a.employee_id = p_user
      AND a.effective_from < m + interval '1 month' AND (a.effective_to IS NULL OR a.effective_to >= m)
      AND COALESCE((SELECT g.action FROM public.payroll_audit_log g WHERE g.organization_id = p_org
        AND g.entity = 'employee_salary_assignment' AND g.entity_id = a.id ORDER BY g.at DESC LIMIT 1), '') <> 'ASSIGNMENT_REJECTED')
  ORDER BY m LIMIT 1;
$$;

-- The period that is still open, and what each worker earned in it. Without p_to it is
-- as long as the last one that was closed, and never goes past today.
CREATE OR REPLACE FUNCTION public.fn_fac_wages(p_org uuid, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE v_after date; v_from date; v_length int; v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; v_to date; v_work jsonb;
BEGIN
  SELECT (data->>'wages_closed_until')::date INTO v_after FROM public.fac_masters
  WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory';
  SELECT doc_date - (data->>'from')::date + 1 INTO v_length FROM public.fac_documents
  WHERE organization_id = p_org AND kind = 'wage_sheet' AND status <> 'cancelled' ORDER BY doc_date DESC LIMIT 1;
  v_to := COALESCE(p_to, LEAST(v_today, v_after + v_length), v_today);
  v_work := public.fn_fac_wage_work(p_org, v_after, v_to);
  v_from := COALESCE(v_after + 1, (SELECT min((w->>'date')::date) FROM jsonb_array_elements(v_work) w), v_to);
  RETURN jsonb_build_object('closed_until', v_after, 'from', v_from, 'to', v_to, 'work', v_work,
    'workers', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'name', m.name, 'day_rate', COALESCE((m.data->>'day_rate')::numeric, 0),
        'pieces', COALESCE(w.pieces, 0), 'piece_pay', COALESCE(w.pay, 0), 'has_login', m.user_id IS NOT NULL,
        'salary_month', CASE WHEN m.user_id IS NOT NULL THEN public.fn_fac_salary_month(p_org, m.user_id, v_to) END) ORDER BY m.name, m.code), '[]')
      FROM public.fac_masters m LEFT JOIN (
        SELECT (x->>'worker_id')::uuid AS worker_id, sum((x->>'pieces')::numeric) AS pieces, sum((x->>'pay')::numeric) AS pay
        FROM jsonb_array_elements(v_work) x GROUP BY 1) w ON w.worker_id = m.id
      WHERE m.organization_id = p_org AND m.kind = 'worker' AND (m.is_active OR w.worker_id IS NOT NULL)),
    'accounts', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY type DESC, name), '[]')
      FROM public.acc_ledgers WHERE organization_id = p_org AND is_active AND type IN ('cash', 'bank')));
END $$;

-- A ledger of the standard chart of accounts, by its code or its name. Made if it is missing.
CREATE OR REPLACE FUNCTION public.fn_fac_ledger(p_org uuid, p_code text, p_name text, p_category text, p_type text, p_balance text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.acc_ledgers WHERE organization_id = p_org AND (code = p_code OR lower(name) = lower(p_name))
  ORDER BY code = p_code DESC NULLS LAST LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.acc_ledgers (organization_id, name, code, category, type, opening_balance_type, current_balance_type)
    VALUES (p_org, p_name, p_code, p_category, p_type, p_balance, p_balance) RETURNING id INTO v_id;
  END IF;
  RETURN v_id;
END $$;

-- Closes a period. In one step it saves the sheet, puts the wages of employees on salary
-- into their next salary, posts one voucher for everybody else, and locks the period.
--   p_doc    request_key, prefix, doc_date (the last day), account_id (empty: paid later), data
--   p_lines  worker_id, seen_pay (the piece wages that were on the screen), days, extra, deduction, note
CREATE OR REPLACE FUNCTION public.fn_fac_close_wages(p_org uuid, p_actor uuid, p_doc jsonb, p_lines jsonb)
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE
  v_doc public.fac_documents; v_setting public.fac_masters; v_after date; v_to date := (p_doc->>'doc_date')::date; v_from date;
  v_work jsonb; r record; v_line jsonb; v_lines jsonb := '[]'; v_gross numeric; v_month date; v_adjust uuid; v_label text; v_account uuid;
  v_cash_gross numeric := 0; v_cash_cut numeric := 0; v_total numeric := 0; v_pieces numeric := 0; v_entries jsonb; v_voucher uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  SELECT * INTO v_doc FROM public.fac_documents WHERE organization_id = p_org AND request_key = (p_doc->>'request_key')::uuid;
  IF FOUND THEN RETURN v_doc; END IF;

  SELECT * INTO v_setting FROM public.fac_masters WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Set up the factory first' USING ERRCODE = 'P0001'; END IF;
  v_after := (v_setting.data->>'wages_closed_until')::date;
  IF v_to <= v_after THEN RAISE EXCEPTION 'Wages are already closed up to %', to_char(v_after, 'DD Mon YYYY') USING ERRCODE = 'P0001'; END IF;
  v_account := (p_doc->>'account_id')::uuid;
  IF v_account IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.acc_ledgers WHERE id = v_account AND organization_id = p_org AND type IN ('cash', 'bank')) THEN
    RAISE EXCEPTION 'Choose the cash or bank account' USING ERRCODE = 'P0001';
  END IF;
  v_work := public.fn_fac_wage_work(p_org, v_after, v_to);
  v_from := COALESCE(v_after + 1, (SELECT min((w->>'date')::date) FROM jsonb_array_elements(v_work) w), v_to);
  v_label := 'Factory wages ' || to_char(v_from, 'DD Mon') || ' to ' || to_char(v_to, 'DD Mon YYYY');

  FOR r IN
    SELECT m.id, m.name, m.code, m.user_id, COALESCE((m.data->>'day_rate')::numeric, 0) AS day_rate, COALESCE(w.pieces, 0) AS pieces,
      COALESCE(w.pay, 0) AS piece_pay, COALESCE((l.x->>'seen_pay')::numeric, 0) AS seen, COALESCE((l.x->>'days')::numeric, 0) AS days,
      COALESCE((l.x->>'extra')::numeric, 0) AS extra, COALESCE((l.x->>'deduction')::numeric, 0) AS cut, l.x->>'note' AS note
    FROM public.fac_masters m
    LEFT JOIN (SELECT (x->>'worker_id')::uuid AS worker_id, sum((x->>'pieces')::numeric) AS pieces, sum((x->>'pay')::numeric) AS pay
               FROM jsonb_array_elements(v_work) x GROUP BY 1) w ON w.worker_id = m.id
    LEFT JOIN (SELECT DISTINCT ON (x->>'worker_id') x FROM jsonb_array_elements(p_lines) x) l ON l.x->>'worker_id' = m.id::text
    WHERE m.organization_id = p_org AND m.kind = 'worker' AND (w.worker_id IS NOT NULL OR l.x IS NOT NULL)
    ORDER BY m.name, m.code
  LOOP
    -- Somebody entered or cancelled work while this sheet was being checked.
    IF r.piece_pay <> r.seen THEN
      RAISE EXCEPTION 'The work of % has changed since you opened this. Load the wages again.', r.name USING ERRCODE = 'P0001';
    END IF;
    IF LEAST(r.days, r.extra, r.cut) < 0 THEN RAISE EXCEPTION '%: use numbers of 0 or more', r.name USING ERRCODE = 'P0001'; END IF;
    -- The first sheet has no earlier one to count the days from.
    IF v_after IS NOT NULL AND r.days > v_to - v_from + 1 THEN RAISE EXCEPTION '%: there are only % days in this period', r.name, v_to - v_from + 1 USING ERRCODE = 'P0001'; END IF;
    IF r.days > 0 AND r.day_rate = 0 THEN RAISE EXCEPTION '% has no daily wage. Add it under Workers.', r.name USING ERRCODE = 'P0001'; END IF;
    v_gross := r.piece_pay + round(r.days * r.day_rate, 2) + r.extra;
    CONTINUE WHEN v_gross = 0 AND r.cut = 0 AND r.pieces = 0;
    IF r.cut > v_gross THEN RAISE EXCEPTION '%: the advance taken back is more than the wages', r.name USING ERRCODE = 'P0001'; END IF;

    v_line := jsonb_strip_nulls(jsonb_build_object('line', jsonb_array_length(v_lines) + 1, 'worker_id', r.id, 'name', r.name, 'code', r.code,
      'pieces', r.pieces, 'piece_pay', r.piece_pay, 'days', r.days, 'day_rate', r.day_rate, 'day_pay', round(r.days * r.day_rate, 2),
      'extra', r.extra, 'deduction', r.cut, 'note', r.note, 'qty', r.pieces, 'net', v_gross - r.cut));
    v_month := CASE WHEN r.user_id IS NOT NULL AND v_gross > 0 THEN public.fn_fac_salary_month(p_org, r.user_id, v_to) END;
    IF v_month IS NOT NULL THEN
      INSERT INTO public.payroll_adjustments (organization_id, employee_id, month, year, label, type, amount, reason, created_by)
      VALUES (p_org, r.user_id, extract(month FROM v_month), extract(year FROM v_month), v_label, 'earning', v_gross, COALESCE(r.note, v_label), p_actor)
      RETURNING id INTO v_adjust;
      v_line := v_line || jsonb_build_object('salary_month', v_month, 'adjustments', jsonb_build_array(v_adjust));
      IF r.cut > 0 THEN
        INSERT INTO public.payroll_adjustments (organization_id, employee_id, month, year, label, type, amount, reason, created_by)
        VALUES (p_org, r.user_id, extract(month FROM v_month), extract(year FROM v_month), 'Factory wages: advance taken back', 'deduction', r.cut, v_label, p_actor)
        RETURNING id INTO v_adjust;
        v_line := v_line || jsonb_build_object('adjustments', (v_line->'adjustments') || to_jsonb(v_adjust));
      END IF;
    ELSE v_cash_gross := v_cash_gross + v_gross; v_cash_cut := v_cash_cut + r.cut; END IF;
    v_total := v_total + v_gross - r.cut; v_pieces := v_pieces + r.pieces; v_lines := v_lines || jsonb_build_array(v_line);
  END LOOP;
  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'There are no wages up to %', to_char(v_to, 'DD Mon YYYY') USING ERRCODE = 'P0001'; END IF;

  v_doc := public.fn_fac_post_document(p_org, p_actor, p_doc || jsonb_build_object('kind', 'wage_sheet', 'status', 'done', 'lines', v_lines,
    'total_qty', v_pieces, 'total_amount', v_total, 'data', COALESCE(p_doc->'data', '{}') || jsonb_strip_nulls(jsonb_build_object('after', v_after, 'from', v_from,
      'workers', jsonb_array_length(v_lines), 'paid_now', v_cash_gross - v_cash_cut, 'account', (SELECT name FROM public.acc_ledgers WHERE id = v_account)))), '[]');

  IF v_cash_gross > 0 THEN
    v_entries := jsonb_build_array(jsonb_build_object('ledger_id', public.fn_fac_ledger(p_org, 'EXP-SAL-01', 'Salaries & Wages Expense', 'expense', 'general', 'DR'),
      'dr_cr', 'DR', 'amount', v_cash_gross));
    IF v_cash_cut > 0 THEN
      v_entries := v_entries || jsonb_build_array(jsonb_build_object('ledger_id',
        public.fn_fac_ledger(p_org, 'AST-EMP-ADV', 'Loans & Advances to Employees', 'asset', 'general', 'DR'), 'dr_cr', 'CR', 'amount', v_cash_cut));
    END IF;
    IF v_cash_gross > v_cash_cut THEN
      v_entries := v_entries || jsonb_build_array(jsonb_build_object('ledger_id',
        COALESCE(v_account, public.fn_fac_ledger(p_org, 'LIA-SAL-PAY', 'Salaries Payable (Net)', 'liability', 'general', 'CR')), 'dr_cr', 'CR', 'amount', v_cash_gross - v_cash_cut));
    END IF;
    BEGIN
      v_voucher := (public.fn_acc_post_voucher(jsonb_build_object('organization_id', p_org, 'created_by', p_actor, 'voucher_date', v_to,
        'voucher_type', CASE WHEN v_account IS NOT NULL AND v_cash_gross > v_cash_cut THEN 'payment' ELSE 'journal' END, 'narration', v_label || ', ' || v_doc.doc_no,
        'source_module', 'factory', 'source_entity_type', 'wage_sheet', 'source_entity_id', v_doc.id, 'lines', v_entries))->>'id')::uuid;
    EXCEPTION WHEN insufficient_privilege THEN
      -- Accounts uses this code for a period that is locked.
      RAISE EXCEPTION '%', SQLERRM USING ERRCODE = 'P0001';
    END;
    UPDATE public.fac_documents SET voucher_id = v_voucher WHERE id = v_doc.id RETURNING * INTO v_doc;
  END IF;

  UPDATE public.fac_masters SET data = data || jsonb_build_object('wages_closed_until', v_to), version = version + 1, updated_at = now() WHERE id = v_setting.id;
  RETURN v_doc;
END $$;

-- Takes back what closing did. Called by fn_fac_cancel_document, which holds the lock.
CREATE OR REPLACE FUNCTION public.fn_fac_undo_wages(p_org uuid, p_actor uuid, p_id uuid, p_reason text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_doc public.fac_documents; v_setting public.fac_masters; v_ids uuid[]; v_name text;
BEGIN
  SELECT * INTO v_doc FROM public.fac_documents WHERE id = p_id AND organization_id = p_org AND kind = 'wage_sheet';
  SELECT * INTO v_setting FROM public.fac_masters WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory' FOR UPDATE;
  IF v_doc.doc_date IS DISTINCT FROM (v_setting.data->>'wages_closed_until')::date THEN
    RAISE EXCEPTION 'Cancel the wage sheets after this one first' USING ERRCODE = 'P0001';
  END IF;

  SELECT array_agg(a::uuid) INTO v_ids FROM jsonb_array_elements(v_doc.lines) l, jsonb_array_elements_text(COALESCE(l->'adjustments', '[]')) a;
  -- Once a salary is calculated it holds these wages, so taking them back here would pay them twice.
  SELECT u.name INTO v_name FROM public.payroll_adjustments a JOIN public.users u ON u.id = a.employee_id
  WHERE a.id = ANY (v_ids) AND a.organization_id = p_org AND (a.status = 'applied' OR EXISTS (
    SELECT 1 FROM public.payroll_runs r WHERE r.organization_id = p_org AND r.month = a.month AND r.year = a.year AND r.status <> 'draft')) LIMIT 1;
  IF v_name IS NOT NULL THEN
    RAISE EXCEPTION 'The salary of % already includes these wages. Correct it under Payroll.', v_name USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.payroll_adjustments SET status = 'cancelled', updated_at = now() WHERE id = ANY (v_ids) AND organization_id = p_org;

  IF EXISTS (SELECT 1 FROM public.acc_vouchers WHERE id = v_doc.voucher_id AND organization_id = p_org AND NOT is_cancelled) THEN
    PERFORM public.fn_acc_cancel_voucher(p_org, v_doc.voucher_id, p_actor, p_reason);
  END IF;
  UPDATE public.fac_masters SET data = jsonb_strip_nulls(data || jsonb_build_object('wages_closed_until', v_doc.data->>'after')),
    version = version + 1, updated_at = now() WHERE id = v_setting.id;
END $$;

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

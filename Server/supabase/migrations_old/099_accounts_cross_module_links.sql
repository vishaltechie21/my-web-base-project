-- ============================================================================
-- Migration: 099_accounts_cross_module_links.sql
-- Created:   2026-12-25
-- Purpose:   Connects CRM (Real Estate), HRMS (Payroll), and Hospital (HMS)
--            to the single double-entry Accounts core (migration 095) with:
--              1. Idempotent source links on acc_vouchers
--              2. acc_cost_centers (Project / HMS Dept / HRMS Dept / Branch)
--              3. acc_integration_events outbox queue
--              4. acc_counters atomic voucher numbering
--              5. Atomic RPCs: fn_acc_next_voucher_no, fn_acc_post_voucher,
--                 fn_acc_cancel_voucher, fn_acc_trial_balance
--
-- Idempotent: safe to re-run without duplicate objects or data corruption.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Source traceability columns & idempotency guard on public.acc_vouchers
-- ---------------------------------------------------------------------------
ALTER TABLE public.acc_vouchers
  ADD COLUMN IF NOT EXISTS source_module TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS source_entity_type TEXT NULL,
  ADD COLUMN IF NOT EXISTS source_entity_id UUID NULL;

DO $$ BEGIN
  ALTER TABLE public.acc_vouchers
    ADD CONSTRAINT acc_vouchers_source_module_check
    CHECK (source_module IN ('manual', 'crm', 'hrms', 'hospital'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Guarantees zero duplicate auto-postings from CRM / HRMS / Hospital retries
CREATE UNIQUE INDEX IF NOT EXISTS idx_acc_vouchers_source_idempotency
  ON public.acc_vouchers (organization_id, source_module, source_entity_type, source_entity_id)
  WHERE source_entity_id IS NOT NULL AND is_cancelled = false;

CREATE INDEX IF NOT EXISTS idx_acc_vouchers_source_lookup
  ON public.acc_vouchers (organization_id, source_module, voucher_date DESC);

-- ---------------------------------------------------------------------------
-- 2. Cost Centers (Project / Hospital Dept / HRMS Dept / Branch)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.acc_cost_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NULL,
  cost_center_type TEXT NOT NULL DEFAULT 'general'
    CHECK (cost_center_type IN ('project', 'hms_department', 'hrms_department', 'branch', 'general')),
  source_ref_id UUID NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT acc_cost_centers_org_name_key UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_acc_cost_centers_org_type
  ON public.acc_cost_centers (organization_id, cost_center_type)
  WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_acc_cost_centers_source_ref
  ON public.acc_cost_centers (organization_id, cost_center_type, source_ref_id)
  WHERE source_ref_id IS NOT NULL;

DO $$ BEGIN
  ALTER TABLE public.acc_voucher_lines
    ADD CONSTRAINT acc_voucher_lines_cost_center_fkey
    FOREIGN KEY (cost_center_id) REFERENCES public.acc_cost_centers(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_acc_vl_cost_center
  ON public.acc_voucher_lines (cost_center_id)
  WHERE cost_center_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Cross-Module Integration Outbox Queue
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.acc_integration_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  source_module TEXT NOT NULL CHECK (source_module IN ('crm', 'hrms', 'hospital')),
  event_type TEXT NOT NULL,
  source_entity_type TEXT NOT NULL,
  source_entity_id UUID NOT NULL,
  event_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'posted', 'failed', 'ignored')),
  voucher_id UUID NULL REFERENCES public.acc_vouchers(id) ON DELETE SET NULL,
  error_message TEXT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  processed_at TIMESTAMPTZ NULL,
  processed_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT acc_integration_events_idempotency_key
    UNIQUE (organization_id, source_module, event_type, source_entity_type, source_entity_id)
);

CREATE INDEX IF NOT EXISTS idx_acc_int_events_org_status
  ON public.acc_integration_events (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_acc_int_events_module
  ON public.acc_integration_events (organization_id, source_module, status);

-- ---------------------------------------------------------------------------
-- 4. Atomic Per-Organization Voucher Sequence Counters
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.acc_counters (
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  voucher_type TEXT NOT NULL,
  financial_year TEXT NOT NULL,
  last_value BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, voucher_type, financial_year)
);

CREATE OR REPLACE FUNCTION public.fn_acc_next_voucher_no(
  p_organization_id UUID,
  p_voucher_type TEXT,
  p_financial_year TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_next BIGINT;
  v_prefix TEXT;
BEGIN
  INSERT INTO public.acc_counters (organization_id, voucher_type, financial_year, last_value)
  VALUES (p_organization_id, p_voucher_type, p_financial_year, 1)
  ON CONFLICT (organization_id, voucher_type, financial_year)
  DO UPDATE SET
    last_value = public.acc_counters.last_value + 1,
    updated_at = now()
  RETURNING last_value INTO v_next;

  v_prefix := CASE p_voucher_type
    WHEN 'payment'           THEN 'PV'
    WHEN 'receipt'           THEN 'RV'
    WHEN 'contra'            THEN 'CV'
    WHEN 'journal'           THEN 'JV'
    WHEN 'cheque_return'     THEN 'CRV'
    WHEN 'reversing_journal' THEN 'RJV'
    WHEN 'memorandum'        THEN 'MV'
    WHEN 'sales_invoice'     THEN 'SI'
    WHEN 'credit_note'       THEN 'CN'
    WHEN 'sales_debit_note'  THEN 'SDN'
    WHEN 'purchase_invoice'  THEN 'PI'
    WHEN 'debit_note'        THEN 'DN'
    ELSE 'VCH'
  END;

  RETURN v_prefix || '-' || p_financial_year || '-' || LPAD(v_next::text, 5, '0');
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Helper: Apply a signed DR/CR delta to acc_ledgers.current_balance
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_acc_apply_ledger_delta(
  p_ledger_id UUID,
  p_dr_cr TEXT,
  p_amount NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  v_bal NUMERIC(16,2);
  v_type TEXT;
  v_signed NUMERIC(16,2);
BEGIN
  SELECT current_balance, current_balance_type
    INTO v_bal, v_type
  FROM public.acc_ledgers
  WHERE id = p_ledger_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ledger % not found', p_ledger_id USING ERRCODE = 'P0002';
  END IF;

  -- Signed convention: DR is positive, CR is negative
  v_signed := CASE WHEN v_type = 'DR' THEN v_bal ELSE -v_bal END;
  v_signed := v_signed + CASE WHEN p_dr_cr = 'DR' THEN p_amount ELSE -p_amount END;

  UPDATE public.acc_ledgers
  SET current_balance = ABS(v_signed),
      current_balance_type = CASE WHEN v_signed >= 0 THEN 'DR' ELSE 'CR' END,
      updated_at = now()
  WHERE id = p_ledger_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Atomic Voucher Posting RPC (Balanced DR = CR, Period Lock, Audit Hash)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_acc_post_voucher(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_org_id UUID := (p_payload->>'organization_id')::UUID;
  v_actor_id UUID := NULLIF(p_payload->>'created_by', '')::UUID;
  v_voucher_type TEXT := p_payload->>'voucher_type';
  v_voucher_date DATE := COALESCE(NULLIF(p_payload->>'voucher_date', '')::DATE, CURRENT_DATE);
  v_effective_date DATE := COALESCE(NULLIF(p_payload->>'effective_date', '')::DATE, v_voucher_date);
  v_fy TEXT;
  v_voucher_no TEXT;
  v_status TEXT := COALESCE(NULLIF(p_payload->>'status', ''), 'posted');
  v_source_module TEXT := COALESCE(NULLIF(p_payload->>'source_module', ''), 'manual');
  v_source_entity_type TEXT := NULLIF(p_payload->>'source_entity_type', '');
  v_source_entity_id UUID := NULLIF(p_payload->>'source_entity_id', '')::UUID;
  v_party_ledger_id UUID := NULLIF(p_payload->>'party_ledger_id', '')::UUID;
  v_round_off NUMERIC(8,2) := COALESCE((p_payload->>'round_off')::NUMERIC, 0);
  v_lines JSONB := COALESCE(p_payload->'lines', '[]'::JSONB);
  v_allocs JSONB := COALESCE(p_payload->'bill_allocations', '[]'::JSONB);
  v_line JSONB;
  v_alloc JSONB;
  v_line_no INT := 0;
  v_dr_total NUMERIC(16,2) := 0;
  v_cr_total NUMERIC(16,2) := 0;
  v_tax_total NUMERIC(16,2) := 0;
  v_line_amount NUMERIC(16,2);
  v_line_dr_cr TEXT;
  v_line_ledger_id UUID;
  v_voucher_id UUID;
  v_lock_date DATE;
  v_snapshot JSONB;
  v_hash TEXT;
BEGIN
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'organization_id is required' USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(v_lines) < 2 THEN
    RAISE EXCEPTION 'A voucher requires at least 2 line entries' USING ERRCODE = '22023';
  END IF;

  -- Check period lock configured in acc_configurations
  SELECT NULLIF(config_value->>'locked_until', '')::DATE
    INTO v_lock_date
  FROM public.acc_configurations
  WHERE organization_id = v_org_id
    AND category = 'period_lock'
    AND config_key = 'global'
    AND is_active = true;

  IF v_lock_date IS NOT NULL AND v_voucher_date <= v_lock_date THEN
    RAISE EXCEPTION 'Accounting period is locked through %', v_lock_date USING ERRCODE = '42501';
  END IF;

  -- Derive Indian Financial Year (Apr–Mar) if not explicitly provided
  v_fy := NULLIF(p_payload->>'financial_year', '');
  IF v_fy IS NULL THEN
    IF EXTRACT(MONTH FROM v_voucher_date) >= 4 THEN
      v_fy := EXTRACT(YEAR FROM v_voucher_date)::INT::TEXT || '-' ||
              RIGHT((EXTRACT(YEAR FROM v_voucher_date)::INT + 1)::TEXT, 2);
    ELSE
      v_fy := (EXTRACT(YEAR FROM v_voucher_date)::INT - 1)::TEXT || '-' ||
              RIGHT(EXTRACT(YEAR FROM v_voucher_date)::INT::TEXT, 2);
    END IF;
  END IF;

  -- Validate double-entry balance and ledger ownership
  FOR v_line IN SELECT * FROM jsonb_array_elements(v_lines) LOOP
    v_line_amount := ROUND(COALESCE((v_line->>'amount')::NUMERIC, 0), 2);
    v_line_dr_cr := UPPER(COALESCE(v_line->>'dr_cr', ''));
    v_line_ledger_id := (v_line->>'ledger_id')::UUID;

    IF v_line_amount <= 0 THEN
      RAISE EXCEPTION 'Every voucher line amount must be positive' USING ERRCODE = '22023';
    END IF;
    IF v_line_dr_cr NOT IN ('DR', 'CR') THEN
      RAISE EXCEPTION 'Line dr_cr must be DR or CR' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.acc_ledgers
      WHERE id = v_line_ledger_id AND organization_id = v_org_id
    ) THEN
      RAISE EXCEPTION 'Ledger % does not belong to this organization', v_line_ledger_id USING ERRCODE = '23503';
    END IF;

    IF v_line_dr_cr = 'DR' THEN
      v_dr_total := v_dr_total + v_line_amount;
    ELSE
      v_cr_total := v_cr_total + v_line_amount;
    END IF;

    v_tax_total := v_tax_total
      + COALESCE((v_line->>'cgst_amount')::NUMERIC, 0)
      + COALESCE((v_line->>'sgst_amount')::NUMERIC, 0)
      + COALESCE((v_line->>'igst_amount')::NUMERIC, 0);
  END LOOP;

  IF v_dr_total <> v_cr_total THEN
    RAISE EXCEPTION 'Unbalanced voucher: DR (%) does not equal CR (%)', v_dr_total, v_cr_total
      USING ERRCODE = '22023';
  END IF;

  v_voucher_no := NULLIF(p_payload->>'voucher_no', '');
  IF v_voucher_no IS NULL THEN
    v_voucher_no := public.fn_acc_next_voucher_no(v_org_id, v_voucher_type, v_fy);
  END IF;

  INSERT INTO public.acc_vouchers (
    organization_id, voucher_type, voucher_no, voucher_date, effective_date,
    financial_year, party_ledger_id, total_amount, tax_amount, round_off,
    currency, exchange_rate, status, reference_no, reference_date, narration,
    metadata, source_module, source_entity_type, source_entity_id, created_by
  )
  VALUES (
    v_org_id, v_voucher_type, v_voucher_no, v_voucher_date, v_effective_date,
    v_fy, v_party_ledger_id, v_dr_total, v_tax_total, v_round_off,
    COALESCE(NULLIF(p_payload->>'currency', ''), 'INR'),
    COALESCE((p_payload->>'exchange_rate')::NUMERIC, 1),
    v_status,
    NULLIF(p_payload->>'reference_no', ''),
    NULLIF(p_payload->>'reference_date', '')::DATE,
    NULLIF(p_payload->>'narration', ''),
    COALESCE(p_payload->'metadata', '{}'::JSONB),
    v_source_module, v_source_entity_type, v_source_entity_id, v_actor_id
  )
  RETURNING id INTO v_voucher_id;

  -- Insert lines & update ledger balances if status = 'posted'
  FOR v_line IN SELECT * FROM jsonb_array_elements(v_lines) LOOP
    v_line_no := v_line_no + 1;
    v_line_amount := ROUND((v_line->>'amount')::NUMERIC, 2);
    v_line_dr_cr := UPPER(v_line->>'dr_cr');
    v_line_ledger_id := (v_line->>'ledger_id')::UUID;

    INSERT INTO public.acc_voucher_lines (
      voucher_id, line_no, ledger_id, dr_cr, amount, amount_fx,
      item_name, quantity, rate, unit, hsn_sac_code, gst_rate,
      cgst_amount, sgst_amount, igst_amount, cost_center_id, line_narration, metadata
    )
    VALUES (
      v_voucher_id, v_line_no, v_line_ledger_id, v_line_dr_cr, v_line_amount,
      COALESCE((v_line->>'amount_fx')::NUMERIC, v_line_amount),
      NULLIF(v_line->>'item_name', ''),
      NULLIF(v_line->>'quantity', '')::NUMERIC,
      NULLIF(v_line->>'rate', '')::NUMERIC,
      NULLIF(v_line->>'unit', ''),
      NULLIF(v_line->>'hsn_sac_code', ''),
      COALESCE((v_line->>'gst_rate')::NUMERIC, 0),
      COALESCE((v_line->>'cgst_amount')::NUMERIC, 0),
      COALESCE((v_line->>'sgst_amount')::NUMERIC, 0),
      COALESCE((v_line->>'igst_amount')::NUMERIC, 0),
      NULLIF(v_line->>'cost_center_id', '')::UUID,
      NULLIF(v_line->>'line_narration', ''),
      COALESCE(v_line->'metadata', '{}'::JSONB)
    );

    IF v_status = 'posted' THEN
      PERFORM public.fn_acc_apply_ledger_delta(v_line_ledger_id, v_line_dr_cr, v_line_amount);
    END IF;
  END LOOP;

  -- Optional bill-by-bill allocations
  FOR v_alloc IN SELECT * FROM jsonb_array_elements(v_allocs) LOOP
    INSERT INTO public.acc_bill_allocations (
      organization_id, voucher_id, party_ledger_id, ref_type, ref_no,
      due_date, allocated_amount, dr_cr
    )
    VALUES (
      v_org_id, v_voucher_id,
      (v_alloc->>'party_ledger_id')::UUID,
      v_alloc->>'ref_type',
      v_alloc->>'ref_no',
      NULLIF(v_alloc->>'due_date', '')::DATE,
      ROUND((v_alloc->>'allocated_amount')::NUMERIC, 2),
      UPPER(v_alloc->>'dr_cr')
    );
  END LOOP;

  -- MCA Rule 3(1) audit log snapshot
  v_snapshot := jsonb_build_object(
    'voucher_id', v_voucher_id,
    'voucher_no', v_voucher_no,
    'voucher_type', v_voucher_type,
    'voucher_date', v_voucher_date,
    'total_amount', v_dr_total,
    'status', v_status,
    'source_module', v_source_module,
    'source_entity_type', v_source_entity_type,
    'source_entity_id', v_source_entity_id,
    'lines', v_lines
  );
  v_hash := encode(digest(v_snapshot::text, 'sha256'), 'hex');

  INSERT INTO public.acc_audit_logs (
    organization_id, entity_type, entity_id, version_no, action,
    snapshot_data, performed_by, tamper_hash
  )
  VALUES (
    v_org_id, 'voucher', v_voucher_id, 1, 'created',
    v_snapshot, v_actor_id, v_hash
  );

  RETURN jsonb_build_object(
    'id', v_voucher_id,
    'voucher_no', v_voucher_no,
    'financial_year', v_fy,
    'total_amount', v_dr_total,
    'tax_amount', v_tax_total,
    'status', v_status
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Atomic Voucher Cancellation RPC (Reverses Ledger Balances + Audit Log)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_acc_cancel_voucher(
  p_organization_id UUID,
  p_voucher_id UUID,
  p_actor_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_voucher RECORD;
  v_line RECORD;
  v_next_ver INT;
  v_snapshot JSONB;
BEGIN
  SELECT * INTO v_voucher
  FROM public.acc_vouchers
  WHERE id = p_voucher_id AND organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Voucher not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_voucher.is_cancelled THEN
    RAISE EXCEPTION 'Voucher is already cancelled' USING ERRCODE = '22023';
  END IF;

  IF v_voucher.status = 'posted' THEN
    FOR v_line IN
      SELECT ledger_id, dr_cr, amount
      FROM public.acc_voucher_lines
      WHERE voucher_id = p_voucher_id
    LOOP
      PERFORM public.fn_acc_apply_ledger_delta(
        v_line.ledger_id,
        CASE WHEN v_line.dr_cr = 'DR' THEN 'CR' ELSE 'DR' END,
        v_line.amount
      );
    END LOOP;
  END IF;

  UPDATE public.acc_vouchers
  SET is_cancelled = true,
      status = 'cancelled',
      cancelled_reason = NULLIF(p_reason, ''),
      cancelled_at = now(),
      cancelled_by = p_actor_id,
      updated_at = now()
  WHERE id = p_voucher_id;

  SELECT COALESCE(MAX(version_no), 0) + 1 INTO v_next_ver
  FROM public.acc_audit_logs
  WHERE entity_id = p_voucher_id;

  v_snapshot := jsonb_build_object(
    'voucher_id', p_voucher_id,
    'voucher_no', v_voucher.voucher_no,
    'status', 'cancelled',
    'reason', p_reason
  );

  INSERT INTO public.acc_audit_logs (
    organization_id, entity_type, entity_id, version_no, action,
    snapshot_data, performed_by, tamper_hash
  )
  VALUES (
    p_organization_id, 'voucher', p_voucher_id, v_next_ver, 'cancelled',
    v_snapshot, p_actor_id, encode(digest(v_snapshot::text, 'sha256'), 'hex')
  );

  RETURN jsonb_build_object('id', p_voucher_id, 'status', 'cancelled');
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Trial Balance Aggregate RPC (Zero in-memory full-table scans)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_acc_trial_balance(
  p_organization_id UUID,
  p_from DATE DEFAULT NULL,
  p_to DATE DEFAULT NULL,
  p_cost_center_id UUID DEFAULT NULL
)
RETURNS TABLE (
  ledger_id UUID,
  ledger_name TEXT,
  ledger_code TEXT,
  category TEXT,
  ledger_type TEXT,
  debit NUMERIC,
  credit NUMERIC,
  net_balance NUMERIC,
  balance_type TEXT
)
LANGUAGE sql
STABLE
AS $$
  WITH mov AS (
    SELECT
      vl.ledger_id,
      COALESCE(SUM(CASE WHEN vl.dr_cr = 'DR' THEN vl.amount ELSE 0 END), 0) AS dr,
      COALESCE(SUM(CASE WHEN vl.dr_cr = 'CR' THEN vl.amount ELSE 0 END), 0) AS cr
    FROM public.acc_voucher_lines vl
    INNER JOIN public.acc_vouchers v ON v.id = vl.voucher_id
    WHERE v.organization_id = p_organization_id
      AND v.status = 'posted'
      AND v.is_cancelled = false
      AND (p_from IS NULL OR v.voucher_date >= p_from)
      AND (p_to IS NULL OR v.voucher_date <= p_to)
      AND (p_cost_center_id IS NULL OR vl.cost_center_id = p_cost_center_id)
    GROUP BY vl.ledger_id
  )
  SELECT
    l.id AS ledger_id,
    l.name AS ledger_name,
    l.code AS ledger_code,
    l.category,
    l.type AS ledger_type,
    COALESCE(mov.dr, 0) + (CASE WHEN p_from IS NULL AND l.opening_balance_type = 'DR' THEN l.opening_balance ELSE 0 END) AS debit,
    COALESCE(mov.cr, 0) + (CASE WHEN p_from IS NULL AND l.opening_balance_type = 'CR' THEN l.opening_balance ELSE 0 END) AS credit,
    ABS(
      (COALESCE(mov.dr, 0) + CASE WHEN p_from IS NULL AND l.opening_balance_type = 'DR' THEN l.opening_balance ELSE 0 END)
      -
      (COALESCE(mov.cr, 0) + CASE WHEN p_from IS NULL AND l.opening_balance_type = 'CR' THEN l.opening_balance ELSE 0 END)
    ) AS net_balance,
    CASE
      WHEN (COALESCE(mov.dr, 0) + CASE WHEN p_from IS NULL AND l.opening_balance_type = 'DR' THEN l.opening_balance ELSE 0 END)
         >= (COALESCE(mov.cr, 0) + CASE WHEN p_from IS NULL AND l.opening_balance_type = 'CR' THEN l.opening_balance ELSE 0 END)
      THEN 'DR'
      ELSE 'CR'
    END AS balance_type
  FROM public.acc_ledgers l
  LEFT JOIN mov ON mov.ledger_id = l.id
  WHERE l.organization_id = p_organization_id
    AND l.type <> 'group'
    AND (
      COALESCE(mov.dr, 0) > 0
      OR COALESCE(mov.cr, 0) > 0
      OR (p_from IS NULL AND l.opening_balance > 0)
    )
  ORDER BY l.category, l.name;
$$;

-- ---------------------------------------------------------------------------
-- 9. updated_at triggers + RLS (matching 095 / 097 conventions)
-- ---------------------------------------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['acc_cost_centers', 'acc_integration_events'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%1$s_touch_updated_at ON public.%1$s', t);
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_touch_updated_at BEFORE UPDATE ON public.%1$s
         FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at()', t
    );
  END LOOP;

  FOREACH t IN ARRAY ARRAY['acc_cost_centers', 'acc_integration_events', 'acc_counters'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_org_policy', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)',
      t || '_org_policy', t
    );
  END LOOP;
END $$;

COMMENT ON TABLE public.acc_cost_centers IS 'Cost centers linked to CRM projects, Hospital departments, HRMS departments, or branches.';
COMMENT ON TABLE public.acc_integration_events IS 'Transactional outbox queue for idempotent auto-posting from CRM, HRMS, and Hospital into acc_vouchers.';
COMMENT ON TABLE public.acc_counters IS 'Per-organization atomic sequence counter for Accounts voucher numbers.';

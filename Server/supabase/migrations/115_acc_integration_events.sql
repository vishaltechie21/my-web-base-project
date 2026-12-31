-- 115_acc_integration_events.sql
-- Accounts: table acc_integration_events

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_integration_events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  source_module text NOT NULL,
  event_type text NOT NULL,
  source_entity_type text NOT NULL,
  source_entity_id uuid NOT NULL,
  event_date date NOT NULL DEFAULT CURRENT_DATE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  voucher_id uuid,
  error_message text,
  attempts integer NOT NULL DEFAULT 0,
  processed_at timestamptz,
  processed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_integration_events_pkey PRIMARY KEY (id),
  CONSTRAINT acc_integration_events_idempotency_key UNIQUE (organization_id, source_module, event_type, source_entity_type, source_entity_id),
  CONSTRAINT acc_integration_events_status_check CHECK (status IN ('pending', 'posted', 'failed', 'ignored')),
  CONSTRAINT acc_integration_events_source_module_check CHECK (source_module IN ('crm', 'hrms', 'hospital', 'factory')),
  CONSTRAINT acc_integration_events_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT acc_integration_events_voucher_id_fkey FOREIGN KEY (voucher_id) REFERENCES public.acc_vouchers(id) ON DELETE SET NULL,
  CONSTRAINT acc_integration_events_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_acc_int_events_org_status ON public.acc_integration_events (organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_acc_int_events_module ON public.acc_integration_events (organization_id, source_module, status);

CREATE OR REPLACE TRIGGER trg_acc_integration_events_touch_updated_at BEFORE UPDATE ON public.acc_integration_events
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

ALTER TABLE public.acc_integration_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_integration_events_org_policy" ON public.acc_integration_events;
CREATE POLICY "acc_integration_events_org_policy" ON public.acc_integration_events FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMENT ON TABLE public.acc_integration_events IS 'Transactional outbox queue for idempotent auto-posting from CRM, HRMS, and Hospital into acc_vouchers.';

COMMIT;

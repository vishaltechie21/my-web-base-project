-- 106_acc_audit_logs.sql
-- Accounts: table acc_audit_logs

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_audit_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  entity_type text NOT NULL DEFAULT 'voucher',
  entity_id uuid NOT NULL,
  version_no integer NOT NULL DEFAULT 1,
  action text NOT NULL,
  snapshot_data jsonb NOT NULL,
  diff_data jsonb,
  performed_by uuid,
  ip_address text,
  user_agent text,
  tamper_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_audit_logs_pkey PRIMARY KEY (id),
  CONSTRAINT acc_audit_version_key UNIQUE (entity_id, version_no),
  CONSTRAINT acc_audit_logs_action_check CHECK (action IN ('created', 'updated', 'cancelled', 'deleted')),
  CONSTRAINT acc_audit_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT acc_audit_logs_performed_by_fkey FOREIGN KEY (performed_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_acc_audit_org_entity ON public.acc_audit_logs (organization_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_acc_audit_created ON public.acc_audit_logs (created_at DESC);

ALTER TABLE public.acc_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_audit_logs_policy" ON public.acc_audit_logs;
CREATE POLICY "acc_audit_logs_policy" ON public.acc_audit_logs FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

-- 097_payroll_audit_log.sql
-- HRMS: table payroll_audit_log

BEGIN;

CREATE TABLE IF NOT EXISTS public.payroll_audit_log (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  entity text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  old_value jsonb,
  new_value jsonb,
  user_id uuid,
  at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payroll_audit_log_pkey PRIMARY KEY (id),
  CONSTRAINT payroll_audit_log_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT payroll_audit_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_payroll_audit_log_org ON public.payroll_audit_log (organization_id);
CREATE INDEX IF NOT EXISTS idx_payroll_audit_log_entity ON public.payroll_audit_log (entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_payroll_audit_log_at ON public.payroll_audit_log (at DESC);

COMMIT;

-- 062_migration_parity_reports.sql
-- CRM: table migration_parity_reports

BEGIN;

CREATE TABLE IF NOT EXISTS public.migration_parity_reports (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid,
  total_users integer NOT NULL DEFAULT 0,
  passed_users integer NOT NULL DEFAULT 0,
  failed_users integer NOT NULL DEFAULT 0,
  mismatches jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT migration_parity_reports_pkey PRIMARY KEY (id),
  CONSTRAINT migration_parity_reports_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE
);

COMMIT;

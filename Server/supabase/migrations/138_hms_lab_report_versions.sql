-- 138_hms_lab_report_versions.sql
-- Hospital: table hms_lab_report_versions

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_lab_report_versions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  lab_order_id uuid NOT NULL,
  version_no integer NOT NULL,
  -- The tests and results exactly as they were approved.
  items jsonb NOT NULL,
  -- Why this version replaced the one before it.
  reason text,
  approved_by uuid,
  approver_name text,
  approver_qualification text,
  approver_registration_no text,
  approved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_lab_report_versions_pkey PRIMARY KEY (id),
  CONSTRAINT hms_lab_report_versions_key UNIQUE (lab_order_id, version_no),
  CONSTRAINT hms_lab_report_versions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_report_versions_lab_order_id_fkey FOREIGN KEY (lab_order_id) REFERENCES public.hms_lab_orders(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_report_versions_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.hms_lab_signatories(user_id) ON DELETE SET NULL
);

ALTER TABLE public.hms_lab_report_versions ENABLE ROW LEVEL SECURITY;

COMMIT;

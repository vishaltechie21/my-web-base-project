-- 021_print_formats.sql
-- Core: table print_formats

BEGIN;

CREATE TABLE IF NOT EXISTS public.print_formats (
  organization_id uuid NOT NULL,
  document_key text NOT NULL,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT print_formats_pkey PRIMARY KEY (organization_id, document_key),
  CONSTRAINT print_formats_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT print_formats_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL
);

ALTER TABLE public.print_formats ENABLE ROW LEVEL SECURITY;

COMMIT;

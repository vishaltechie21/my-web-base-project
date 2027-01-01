-- 137_hms_lab_signatories.sql
-- Hospital: table hms_lab_signatories

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_lab_signatories (
  user_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  name text NOT NULL,
  qualification text NOT NULL,
  registration_no text NOT NULL,
  -- A small picture of the signature, as a data URL. Never a public link.
  signature text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_lab_signatories_pkey PRIMARY KEY (user_id),
  CONSTRAINT hms_lab_signatories_signature_check CHECK (length(signature) <= 200000),
  CONSTRAINT hms_lab_signatories_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_signatories_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

ALTER TABLE public.hms_lab_signatories ENABLE ROW LEVEL SECURITY;

COMMIT;

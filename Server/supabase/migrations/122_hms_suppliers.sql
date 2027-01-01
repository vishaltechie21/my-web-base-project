-- 122_hms_suppliers.sql
-- Hospital: table hms_suppliers

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_suppliers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  phone text,
  gstin text,
  drug_license_no text,
  address text,
  credit_days integer NOT NULL DEFAULT 0,
  -- Already owed to the supplier when the store started using this screen.
  opening_balance numeric(12,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_suppliers_pkey PRIMARY KEY (id),
  CONSTRAINT hms_suppliers_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT hms_suppliers_credit_days_check CHECK (credit_days >= 0),
  CONSTRAINT hms_suppliers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

ALTER TABLE public.hms_suppliers ENABLE ROW LEVEL SECURITY;

COMMIT;

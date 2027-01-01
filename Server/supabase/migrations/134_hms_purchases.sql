-- 134_hms_purchases.sql
-- Hospital: table hms_purchases

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_purchases (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'purchase',
  purchase_no text NOT NULL,
  supplier_id uuid NOT NULL,
  bill_no text,
  bill_date date NOT NULL DEFAULT CURRENT_DATE,
  -- Supplier in another state: the tax is IGST instead of CGST + SGST.
  is_interstate boolean NOT NULL DEFAULT false,
  taxable_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  round_off numeric(8,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  client_ref uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_purchases_pkey PRIMARY KEY (id),
  CONSTRAINT hms_purchases_org_no_key UNIQUE (organization_id, purchase_no),
  CONSTRAINT hms_purchases_kind_check CHECK (kind IN ('purchase', 'return')),
  CONSTRAINT hms_purchases_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_purchases_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.hms_suppliers(id) ON DELETE RESTRICT,
  CONSTRAINT hms_purchases_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_purchases_bill ON public.hms_purchases (organization_id, supplier_id, lower(bill_no))
  WHERE kind = 'purchase' AND bill_no IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_hms_purchases_client_ref ON public.hms_purchases (organization_id, client_ref)
  WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hms_purchases_org_date ON public.hms_purchases (organization_id, bill_date DESC);

ALTER TABLE public.hms_purchases ENABLE ROW LEVEL SECURITY;

COMMIT;

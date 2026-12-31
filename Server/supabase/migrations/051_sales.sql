-- 051_sales.sql
-- CRM: table sales

BEGIN;

CREATE TABLE IF NOT EXISTS public.sales (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  lead_id text NOT NULL,
  quotation_id uuid,
  sale_date date NOT NULL DEFAULT CURRENT_DATE,
  total_amount numeric(15,2) NOT NULL,
  sold_to text,
  sold_by text,
  notes text,
  expected_registry_date date,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT sales_pkey PRIMARY KEY (id),
  CONSTRAINT sales_total_amount_check CHECK (total_amount >= 0),
  CONSTRAINT sales_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  CONSTRAINT sales_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE,
  CONSTRAINT sales_quotation_id_fkey FOREIGN KEY (quotation_id) REFERENCES public.quotations(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_sales_lead_id ON public.sales (lead_id);
CREATE INDEX IF NOT EXISTS idx_sales_quotation_id ON public.sales (quotation_id)
  WHERE quotation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sales_date ON public.sales (sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_created_by ON public.sales (created_by);

COMMIT;

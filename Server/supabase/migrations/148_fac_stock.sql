-- 148_fac_stock.sql
-- Factory: table fac_stock

BEGIN;

CREATE TABLE IF NOT EXISTS public.fac_stock (
  organization_id uuid NOT NULL,
  item_id uuid NOT NULL,
  size text NOT NULL DEFAULT '',
  lot text NOT NULL DEFAULT '',
  place_id uuid NOT NULL,
  qty numeric(14,3) NOT NULL,
  value numeric(16,2) NOT NULL DEFAULT 0,
  first_in date NOT NULL,
  expires_on date,
  CONSTRAINT fac_stock_pkey PRIMARY KEY (organization_id, item_id, size, lot, place_id),
  CONSTRAINT fac_stock_qty_check CHECK (qty >= 0),
  CONSTRAINT fac_stock_value_check CHECK (value >= 0),
  CONSTRAINT fac_stock_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT fac_stock_organization_id_item_id_fkey FOREIGN KEY (organization_id, item_id) REFERENCES public.fac_masters(organization_id, id),
  CONSTRAINT fac_stock_organization_id_place_id_fkey FOREIGN KEY (organization_id, place_id) REFERENCES public.fac_masters(organization_id, id)
);

CREATE INDEX IF NOT EXISTS idx_fac_stock_place ON public.fac_stock (organization_id, place_id)
  WHERE qty > 0;

ALTER TABLE public.fac_stock ENABLE ROW LEVEL SECURITY;

COMMIT;

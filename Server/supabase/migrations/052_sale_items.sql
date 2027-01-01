-- 052_sale_items.sql
-- CRM: table sale_items

BEGIN;

CREATE TABLE IF NOT EXISTS public.sale_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL,
  plot_id uuid NOT NULL,
  sold_price numeric(15,2) NOT NULL,
  item_order integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT sale_items_pkey PRIMARY KEY (id),
  CONSTRAINT sale_items_sale_id_plot_id_key UNIQUE (sale_id, plot_id),
  CONSTRAINT sale_items_sold_price_check CHECK (sold_price > 0),
  CONSTRAINT sale_items_plot_id_fkey FOREIGN KEY (plot_id) REFERENCES public.plots(id) ON DELETE RESTRICT,
  CONSTRAINT sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON public.sale_items (sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_plot_id ON public.sale_items (plot_id);

COMMIT;

-- 050_quotation_items.sql
-- CRM: table quotation_items

BEGIN;

CREATE TABLE IF NOT EXISTS public.quotation_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL,
  plot_id uuid NOT NULL,
  unit_price numeric(15,2) NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  discount_amount numeric(15,2) NOT NULL DEFAULT 0,
  line_total numeric(15,2) NOT NULL,
  item_order integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT quotation_items_pkey PRIMARY KEY (id),
  CONSTRAINT quotation_items_quotation_id_plot_id_key UNIQUE (quotation_id, plot_id),
  CONSTRAINT quotation_items_unit_price_check CHECK (unit_price > 0),
  CONSTRAINT quotation_items_line_total_check CHECK (line_total > 0),
  CONSTRAINT quotation_items_quantity_check CHECK (quantity > 0),
  CONSTRAINT quotation_items_discount_amount_check CHECK (discount_amount >= 0),
  CONSTRAINT quotation_items_quotation_id_fkey FOREIGN KEY (quotation_id) REFERENCES public.quotations(id) ON DELETE CASCADE,
  CONSTRAINT quotation_items_plot_id_fkey FOREIGN KEY (plot_id) REFERENCES public.plots(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation_id ON public.quotation_items (quotation_id);
CREATE INDEX IF NOT EXISTS idx_quotation_items_plot_id ON public.quotation_items (plot_id);

COMMIT;

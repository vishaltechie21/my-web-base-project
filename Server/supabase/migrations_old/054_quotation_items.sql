create table public.quotation_items (
  id uuid not null default gen_random_uuid (),
  quotation_id uuid not null,
  plot_id uuid not null,
  unit_price numeric(15, 2) not null,
  quantity integer not null default 1,
  discount_amount numeric(15, 2) not null default 0,
  line_total numeric(15, 2) not null,
  item_order integer not null default 1,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  constraint quotation_items_pkey primary key (id),
  constraint quotation_items_quotation_id_plot_id_key unique (quotation_id, plot_id),
  constraint quotation_items_quotation_id_fkey foreign KEY (quotation_id) references quotations (id) on delete CASCADE,
  constraint quotation_items_plot_id_fkey foreign KEY (plot_id) references plots (id) on delete RESTRICT,
  constraint quotation_items_unit_price_check check ((unit_price > (0)::numeric)),
  constraint quotation_items_line_total_check check ((line_total > (0)::numeric)),
  constraint quotation_items_quantity_check check ((quantity > 0)),
  constraint quotation_items_discount_amount_check check ((discount_amount >= (0)::numeric))
) TABLESPACE pg_default;

create index IF not exists idx_quotation_items_quotation_id on public.quotation_items using btree (quotation_id) TABLESPACE pg_default;

create index IF not exists idx_quotation_items_plot_id on public.quotation_items using btree (plot_id) TABLESPACE pg_default;
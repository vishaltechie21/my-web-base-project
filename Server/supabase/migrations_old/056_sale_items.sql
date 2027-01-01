create table public.sale_items (
  id uuid not null default gen_random_uuid (),
  sale_id uuid not null,
  plot_id uuid not null,
  sold_price numeric(15, 2) not null,
  item_order integer not null default 1,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  constraint sale_items_pkey primary key (id),
  constraint sale_items_sale_id_plot_id_key unique (sale_id, plot_id),
  constraint sale_items_plot_id_fkey foreign KEY (plot_id) references plots (id) on delete RESTRICT,
  constraint sale_items_sale_id_fkey foreign KEY (sale_id) references sales (id) on delete CASCADE,
  constraint sale_items_sold_price_check check ((sold_price > (0)::numeric))
) TABLESPACE pg_default;

create index IF not exists idx_sale_items_sale_id on public.sale_items using btree (sale_id) TABLESPACE pg_default;

create index IF not exists idx_sale_items_plot_id on public.sale_items using btree (plot_id) TABLESPACE pg_default;
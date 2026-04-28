create table public.sales (
  id uuid not null default gen_random_uuid (),
  lead_id text not null,
  quotation_id uuid null,
  sale_date date not null default CURRENT_DATE,
  total_amount numeric(15, 2) not null,
  sold_to text null,
  sold_by text null,
  notes text null,
  expected_registry_date date null,
  created_by uuid not null,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  constraint sales_pkey primary key (id),
  constraint sales_created_by_fkey foreign KEY (created_by) references users (id) on delete RESTRICT,
  constraint sales_lead_id_fkey foreign KEY (lead_id) references leads (id) on delete CASCADE,
  constraint sales_quotation_id_fkey foreign KEY (quotation_id) references quotations (id) on delete set null,
  constraint sales_total_amount_check check ((total_amount >= (0)::numeric))
) TABLESPACE pg_default;

create index IF not exists idx_sales_lead_id on public.sales using btree (lead_id) TABLESPACE pg_default;

create index IF not exists idx_sales_quotation_id on public.sales using btree (quotation_id) TABLESPACE pg_default
where
  (quotation_id is not null);

create index IF not exists idx_sales_date on public.sales using btree (sale_date desc) TABLESPACE pg_default;

create index IF not exists idx_sales_created_by on public.sales using btree (created_by) TABLESPACE pg_default;
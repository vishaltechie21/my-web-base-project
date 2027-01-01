create table public.quotations (
  id uuid not null default gen_random_uuid (),
  lead_id text not null,
  project_id uuid not null,
  quotation_number text null,
  quotation_date date not null default CURRENT_DATE,
  expiry_date date null,
  total_amount numeric(15, 2) not null,
  notes text null,
  created_by uuid not null,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  constraint quotations_pkey primary key (id),
  constraint quotations_quotation_number_key unique (quotation_number),
  constraint quotations_created_by_fkey foreign KEY (created_by) references users (id) on delete RESTRICT,
  constraint quotations_lead_id_fkey foreign KEY (lead_id) references leads (id) on delete CASCADE,
  constraint quotations_project_id_fkey foreign KEY (project_id) references projects (id) on delete RESTRICT,
  constraint quotations_total_amount_check check ((total_amount >= (0)::numeric))
) TABLESPACE pg_default;

create index IF not exists idx_quotations_lead_id on public.quotations using btree (lead_id) TABLESPACE pg_default;

create index IF not exists idx_quotations_project_id on public.quotations using btree (project_id) TABLESPACE pg_default;

create index IF not exists idx_quotations_date on public.quotations using btree (quotation_date desc) TABLESPACE pg_default;

create index IF not exists idx_quotations_number on public.quotations using btree (quotation_number) TABLESPACE pg_default
where
  (quotation_number is not null);

create index IF not exists idx_quotations_created_by on public.quotations using btree (created_by) TABLESPACE pg_default;
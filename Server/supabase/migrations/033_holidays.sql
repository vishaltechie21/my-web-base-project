create table public.holidays (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  name text not null,
  date date not null,
  description text null,
  is_recurring boolean not null default false,
  created_by uuid not null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint holidays_pkey primary key (id),
  constraint holidays_organization_id_date_key unique (organization_id, date),
  constraint holidays_created_by_fkey foreign KEY (created_by) references users (id) on delete RESTRICT,
  constraint holidays_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_holidays_organization_id on public.holidays using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_holidays_date on public.holidays using btree (date) TABLESPACE pg_default;

create index IF not exists idx_holidays_organization_date on public.holidays using btree (organization_id, date) TABLESPACE pg_default;
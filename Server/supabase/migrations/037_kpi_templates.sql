create table public.kpi_templates (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  name text not null,
  description text null,
  category text null,
  target_value numeric(12, 2) null,
  unit text null,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint kpi_templates_pkey primary key (id),
  constraint kpi_templates_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_kpi_templates_organization_id on public.kpi_templates using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_kpi_templates_is_active on public.kpi_templates using btree (is_active) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_kpi_templates_category on public.kpi_templates using btree (category) TABLESPACE pg_default
where
  (category is not null);

create trigger trg_kpi_templates_touch_updated_at BEFORE
update on kpi_templates for EACH row
execute FUNCTION fn_touch_updated_at ();
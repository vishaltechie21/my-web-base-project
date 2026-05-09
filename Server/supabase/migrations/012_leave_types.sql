create table public.leave_types (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  name text not null,
  max_days_per_year integer not null default 0,
  carry_forward_allowed boolean not null default false,
  requires_approval boolean not null default true,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint leave_types_pkey primary key (id),
  constraint leave_types_organization_id_name_key unique (organization_id, name),
  constraint leave_types_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_leave_types_organization_id on public.leave_types using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_leave_types_is_active on public.leave_types using btree (is_active) TABLESPACE pg_default
where
  (is_active = true);

create trigger trg_leave_types_touch_updated_at BEFORE
update on leave_types for EACH row
execute FUNCTION fn_touch_updated_at ();
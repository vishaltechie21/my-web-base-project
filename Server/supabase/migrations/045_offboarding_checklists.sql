create table public.offboarding_checklists (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  name text not null,
  is_default boolean not null default false,
  items jsonb not null default '[]'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint offboarding_checklists_pkey primary key (id),
  constraint offboarding_checklists_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_offboarding_checklists_organization_id on public.offboarding_checklists using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_offboarding_checklists_is_default on public.offboarding_checklists using btree (is_default) TABLESPACE pg_default
where
  (is_default = true);

create trigger trg_offboarding_checklists_touch_updated_at BEFORE
update on offboarding_checklists for EACH row
execute FUNCTION fn_touch_updated_at ();
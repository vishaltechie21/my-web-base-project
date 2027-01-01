create table public.meta_forms (
  id uuid not null default gen_random_uuid (),
  organization_id uuid null,
  meta_config_id uuid null,
  form_id text not null,
  form_name text not null,
  status text not null default 'active'::text,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  assignment_rule uuid null,
  constraint meta_forms_pkey primary key (id),
  constraint meta_forms_organization_id_form_id_key unique (organization_id, form_id),
  constraint meta_forms_meta_config_id_fkey foreign KEY (meta_config_id) references meta_webhook_config (id) on delete CASCADE,
  constraint meta_forms_assignment_rule_fkey foreign KEY (assignment_rule) references assignment_rules (id) on delete set null,
  constraint meta_forms_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint check_form_name_not_empty check (
    (
      length(
        TRIM(
          both
          from
            form_name
        )
      ) > 0
    )
  ),
  constraint check_status check (
    (
      status = any (
        array['active'::text, 'inactive'::text, 'paused'::text]
      )
    )
  ),
  constraint check_form_id_not_empty check (
    (
      length(
        TRIM(
          both
          from
            form_id
        )
      ) > 0
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_meta_forms_config_id on public.meta_forms using btree (meta_config_id) TABLESPACE pg_default;

create index IF not exists idx_meta_forms_org_id on public.meta_forms using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_meta_forms_form_id on public.meta_forms using btree (form_id) TABLESPACE pg_default;

create index IF not exists idx_meta_forms_status on public.meta_forms using btree (status) TABLESPACE pg_default;

create index IF not exists idx_meta_forms_assignment_rule on public.meta_forms using btree (assignment_rule) TABLESPACE pg_default;
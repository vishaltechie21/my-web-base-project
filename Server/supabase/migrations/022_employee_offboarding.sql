create table public.employee_offboarding (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  checklist_template_id uuid not null,
  status public.onboarding_status not null default 'pending'::onboarding_status,
  exit_date timestamp with time zone not null,
  exit_reason text not null,
  started_at timestamp with time zone not null default now(),
  completed_at timestamp with time zone null,
  assigned_hr_id uuid not null,
  progress jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint employee_offboarding_pkey primary key (id),
  constraint employee_offboarding_assigned_hr_id_fkey foreign KEY (assigned_hr_id) references users (id) on delete RESTRICT,
  constraint employee_offboarding_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_employee_offboarding_status on public.employee_offboarding using btree (status) TABLESPACE pg_default;
create index IF not exists idx_employee_offboarding_assigned_hr_id on public.employee_offboarding using btree (assigned_hr_id) TABLESPACE pg_default;
create index IF not exists idx_employee_offboarding_user_id on public.employee_offboarding using btree (user_id) TABLESPACE pg_default;
create index IF not exists idx_employee_offboarding_checklist_template_id on public.employee_offboarding using btree (checklist_template_id) TABLESPACE pg_default;

create trigger trg_employee_offboarding_touch_updated_at BEFORE
update on employee_offboarding for EACH row
execute FUNCTION fn_touch_updated_at ();

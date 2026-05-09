create table public.employee_onboarding (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  checklist_template_id uuid not null,
  status public.onboarding_status not null default 'pending'::onboarding_status,
  started_at timestamp with time zone not null default now(),
  completed_at timestamp with time zone null,
  assigned_hr_id uuid not null,
  progress jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint employee_onboarding_pkey primary key (id),
  constraint employee_onboarding_assigned_hr_id_fkey foreign KEY (assigned_hr_id) references users (id) on delete RESTRICT,
  constraint employee_onboarding_checklist_template_id_fkey foreign KEY (checklist_template_id) references onboarding_checklists (id) on delete RESTRICT,
  constraint employee_onboarding_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_employee_onboarding_status on public.employee_onboarding using btree (status) TABLESPACE pg_default;

create index IF not exists idx_employee_onboarding_assigned_hr_id on public.employee_onboarding using btree (assigned_hr_id) TABLESPACE pg_default;

create index IF not exists idx_employee_onboarding_user_id on public.employee_onboarding using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_employee_onboarding_checklist_template_id on public.employee_onboarding using btree (checklist_template_id) TABLESPACE pg_default;

create unique INDEX IF not exists idx_employee_onboarding_unique_active_user on public.employee_onboarding using btree (user_id) TABLESPACE pg_default
where
  (
    status = any (
      array[
        'pending'::onboarding_status,
        'in_progress'::onboarding_status
      ]
    )
  );

create trigger trg_employee_onboarding_touch_updated_at BEFORE
update on employee_onboarding for EACH row
execute FUNCTION fn_touch_updated_at ();
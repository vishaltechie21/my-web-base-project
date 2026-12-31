create table public.hrms_tasks (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  title text not null,
  description text null,
  assigned_to uuid not null,
  assigned_by uuid not null,
  status public.hrms_task_status not null default 'pending'::hrms_task_status,
  priority public.hrms_task_priority not null default 'normal'::hrms_task_priority,
  due_date timestamp with time zone not null,
  completed_at timestamp with time zone null,
  completed_by uuid null,
  last_updated_at timestamp with time zone null,
  last_updated_by uuid null,
  update_reminder_hours integer not null default 24,
  performance_impacted boolean not null default false,
  notes text null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  status_update_note text null,
  attachments jsonb null default '[]'::jsonb,
  constraint hrms_tasks_pkey primary key (id),
  constraint hrms_tasks_assigned_by_fkey foreign KEY (assigned_by) references users (id) on delete RESTRICT,
  constraint hrms_tasks_assigned_to_fkey foreign KEY (assigned_to) references users (id) on delete CASCADE,
  constraint hrms_tasks_last_updated_by_fkey foreign KEY (last_updated_by) references users (id) on delete set null,
  constraint hrms_tasks_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint hrms_tasks_completed_by_fkey foreign KEY (completed_by) references users (id) on delete set null,
  constraint check_completed_after_created check (
    (
      (completed_at is null)
      or (completed_at >= created_at)
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_organization_id on public.hrms_tasks using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_assigned_to on public.hrms_tasks using btree (assigned_to) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_assigned_by on public.hrms_tasks using btree (assigned_by) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_status on public.hrms_tasks using btree (status) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_priority on public.hrms_tasks using btree (priority) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_due_date on public.hrms_tasks using btree (due_date) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_created_at on public.hrms_tasks using btree (created_at) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_performance_impacted on public.hrms_tasks using btree (performance_impacted) TABLESPACE pg_default
where
  (performance_impacted = true);

create index IF not exists idx_hrms_tasks_assigned_to_status on public.hrms_tasks using btree (assigned_to, status) TABLESPACE pg_default;

create index IF not exists idx_hrms_tasks_organization_status on public.hrms_tasks using btree (organization_id, status) TABLESPACE pg_default;

create trigger trg_hrms_tasks_touch_updated_at BEFORE
update on hrms_tasks for EACH row
execute FUNCTION fn_touch_updated_at ();
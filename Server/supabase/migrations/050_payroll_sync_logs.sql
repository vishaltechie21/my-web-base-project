create table public.payroll_sync_logs (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  sync_type public.payroll_sync_type not null,
  status public.payroll_sync_status not null,
  records_processed integer not null default 0,
  records_synced integer not null default 0,
  error_message text null,
  sync_started_at timestamp with time zone not null default now(),
  sync_completed_at timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  constraint payroll_sync_logs_pkey primary key (id),
  constraint payroll_sync_logs_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_payroll_sync_logs_organization_id on public.payroll_sync_logs using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_payroll_sync_logs_sync_type on public.payroll_sync_logs using btree (sync_type) TABLESPACE pg_default;

create index IF not exists idx_payroll_sync_logs_status on public.payroll_sync_logs using btree (status) TABLESPACE pg_default;

create index IF not exists idx_payroll_sync_logs_sync_started_at on public.payroll_sync_logs using btree (sync_started_at desc) TABLESPACE pg_default;

create index IF not exists idx_payroll_sync_logs_organization_started on public.payroll_sync_logs using btree (organization_id, sync_started_at desc) TABLESPACE pg_default;
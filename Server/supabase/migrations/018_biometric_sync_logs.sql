create table public.biometric_sync_logs (
  id uuid not null default gen_random_uuid (),
  device_id uuid not null,
  sync_type public.biometric_sync_type not null,
  status public.biometric_sync_status not null,
  records_processed integer not null default 0,
  error_message text null,
  sync_started_at timestamp with time zone not null default now(),
  sync_completed_at timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  constraint biometric_sync_logs_pkey primary key (id),
  constraint biometric_sync_logs_device_id_fkey foreign KEY (device_id) references biometric_devices (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_biometric_sync_logs_device_id on public.biometric_sync_logs using btree (device_id) TABLESPACE pg_default;

create index IF not exists idx_biometric_sync_logs_sync_type on public.biometric_sync_logs using btree (sync_type) TABLESPACE pg_default;

create index IF not exists idx_biometric_sync_logs_status on public.biometric_sync_logs using btree (status) TABLESPACE pg_default;

create index IF not exists idx_biometric_sync_logs_sync_started_at on public.biometric_sync_logs using btree (sync_started_at desc) TABLESPACE pg_default;

create index IF not exists idx_biometric_sync_logs_device_started on public.biometric_sync_logs using btree (device_id, sync_started_at desc) TABLESPACE pg_default;
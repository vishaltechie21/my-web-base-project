create table public.attendance (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  date date not null,
  check_in_time timestamp with time zone not null,
  check_out_time timestamp with time zone null,
  break_duration_minutes integer not null default 0,
  total_work_hours numeric(5, 2) null,
  status public.attendance_status not null default 'present'::attendance_status,
  attendance_source public.attendance_source not null default 'manual'::attendance_source,
  biometric_device_id text null,
  location text null,
  remarks text null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint attendance_pkey primary key (id),
  constraint attendance_user_id_date_key unique (user_id, date),
  constraint attendance_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_attendance_user_id on public.attendance using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_attendance_date on public.attendance using btree (date) TABLESPACE pg_default;

create index IF not exists idx_attendance_user_date on public.attendance using btree (user_id, date desc) TABLESPACE pg_default;

create index IF not exists idx_attendance_status on public.attendance using btree (status) TABLESPACE pg_default;

create index IF not exists idx_attendance_source on public.attendance using btree (attendance_source) TABLESPACE pg_default;

create index IF not exists idx_attendance_biometric_device_id on public.attendance using btree (biometric_device_id) TABLESPACE pg_default
where
  (biometric_device_id is not null);

create trigger trg_attendance_touch_updated_at BEFORE
update on attendance for EACH row
execute FUNCTION fn_touch_updated_at ();
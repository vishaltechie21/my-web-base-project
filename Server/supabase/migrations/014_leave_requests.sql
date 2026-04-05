create table public.leave_requests (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  leave_type_id uuid not null,
  start_date date not null,
  end_date date not null,
  total_days integer not null,
  reason text not null,
  status public.leave_request_status not null default 'pending'::leave_request_status,
  approved_by uuid null,
  approved_at timestamp with time zone null,
  rejection_reason text null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint leave_requests_pkey primary key (id),
  constraint leave_requests_approved_by_fkey foreign KEY (approved_by) references users (id) on delete set null,
  constraint leave_requests_leave_type_id_fkey foreign KEY (leave_type_id) references leave_types (id) on delete RESTRICT,
  constraint leave_requests_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE,
  constraint check_leave_dates check ((end_date >= start_date))
) TABLESPACE pg_default;

create index IF not exists idx_leave_requests_user_id on public.leave_requests using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_leave_requests_leave_type_id on public.leave_requests using btree (leave_type_id) TABLESPACE pg_default;

create index IF not exists idx_leave_requests_status on public.leave_requests using btree (status) TABLESPACE pg_default;

create index IF not exists idx_leave_requests_start_date on public.leave_requests using btree (start_date) TABLESPACE pg_default;

create index IF not exists idx_leave_requests_end_date on public.leave_requests using btree (end_date) TABLESPACE pg_default;

create index IF not exists idx_leave_requests_approved_by on public.leave_requests using btree (approved_by) TABLESPACE pg_default
where
  (approved_by is not null);

create trigger trg_leave_requests_touch_updated_at BEFORE
update on leave_requests for EACH row
execute FUNCTION fn_touch_updated_at ();
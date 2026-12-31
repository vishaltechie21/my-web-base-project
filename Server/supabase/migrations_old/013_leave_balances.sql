create table public.leave_balances (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  leave_type_id uuid not null,
  year integer not null,
  allocated_days integer not null default 0,
  used_days integer not null default 0,
  carried_forward_days integer not null default 0,
  available_days integer GENERATED ALWAYS as (
    (
      (allocated_days + carried_forward_days) - used_days
    )
  ) STORED null,
  updated_at timestamp with time zone not null default now(),
  constraint leave_balances_pkey primary key (id),
  constraint leave_balances_user_id_leave_type_id_year_key unique (user_id, leave_type_id, year),
  constraint leave_balances_leave_type_id_fkey foreign KEY (leave_type_id) references leave_types (id) on delete CASCADE,
  constraint leave_balances_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_leave_balances_user_id on public.leave_balances using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_leave_balances_leave_type_id on public.leave_balances using btree (leave_type_id) TABLESPACE pg_default;

create index IF not exists idx_leave_balances_year on public.leave_balances using btree (year) TABLESPACE pg_default;

create index IF not exists idx_leave_balances_user_year on public.leave_balances using btree (user_id, year) TABLESPACE pg_default;

create trigger trg_leave_balances_touch_updated_at BEFORE
update on leave_balances for EACH row
execute FUNCTION fn_touch_updated_at ();
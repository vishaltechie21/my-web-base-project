create table public.appraisals (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  appraisal_period text not null,
  start_date date not null,
  end_date date not null,
  status public.appraisal_status not null default 'draft'::appraisal_status,
  overall_rating numeric(3, 2) null,
  reviewer_id uuid not null,
  reviewed_at timestamp with time zone null,
  employee_comments text null,
  manager_comments text null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint appraisals_pkey primary key (id),
  constraint appraisals_reviewer_id_fkey foreign KEY (reviewer_id) references users (id) on delete RESTRICT,
  constraint appraisals_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE,
  constraint appraisals_overall_rating_check check (
    (
      (overall_rating >= (1)::numeric)
      and (overall_rating <= (5)::numeric)
    )
  ),
  constraint check_appraisal_dates check ((end_date >= start_date))
) TABLESPACE pg_default;

create index IF not exists idx_appraisals_user_id on public.appraisals using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_appraisals_status on public.appraisals using btree (status) TABLESPACE pg_default;

create index IF not exists idx_appraisals_reviewer_id on public.appraisals using btree (reviewer_id) TABLESPACE pg_default;

create index IF not exists idx_appraisals_period on public.appraisals using btree (appraisal_period) TABLESPACE pg_default;

create index IF not exists idx_appraisals_start_date on public.appraisals using btree (start_date) TABLESPACE pg_default;

create index IF not exists idx_appraisals_end_date on public.appraisals using btree (end_date) TABLESPACE pg_default;

create trigger trg_appraisals_touch_updated_at BEFORE
update on appraisals for EACH row
execute FUNCTION fn_touch_updated_at ();
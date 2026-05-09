create table public.appraisal_feedbacks (
  id uuid not null default gen_random_uuid (),
  appraisal_id uuid not null,
  feedback_type public.appraisal_feedback_type not null,
  title text not null,
  description text not null,
  added_by uuid not null,
  created_at timestamp with time zone not null default now(),
  constraint appraisal_feedbacks_pkey primary key (id),
  constraint appraisal_feedbacks_added_by_fkey foreign KEY (added_by) references users (id) on delete RESTRICT,
  constraint appraisal_feedbacks_appraisal_id_fkey foreign KEY (appraisal_id) references appraisals (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_appraisal_feedbacks_appraisal_id on public.appraisal_feedbacks using btree (appraisal_id) TABLESPACE pg_default;

create index IF not exists idx_appraisal_feedbacks_feedback_type on public.appraisal_feedbacks using btree (feedback_type) TABLESPACE pg_default;

create index IF not exists idx_appraisal_feedbacks_added_by on public.appraisal_feedbacks using btree (added_by) TABLESPACE pg_default;
create table public.feedback (
  id uuid not null default extensions.uuid_generate_v4 (),
  organization_id uuid not null,
  sender_id uuid not null,
  recipient_type public.feedback_recipient_type not null,
  recipient_id uuid null,
  title text not null,
  description text not null,
  type public.feedback_type not null,
  priority public.feedback_priority not null default 'medium'::feedback_priority,
  status public.feedback_status not null default 'new'::feedback_status,
  is_anonymous boolean null default false,
  attachments jsonb null default '[]'::jsonb,
  messages jsonb null default '[]'::jsonb,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  rating integer null,
  sender_type text null default 'client'::text,
  metadata jsonb null,
  constraint feedback_pkey primary key (id),
  constraint feedback_rating_check check (
    (
      (rating >= 1)
      and (rating <= 5)
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_feedback_org_id on public.feedback using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_feedback_sender_id on public.feedback using btree (sender_id) TABLESPACE pg_default;

create index IF not exists idx_feedback_recipient_id on public.feedback using btree (recipient_id) TABLESPACE pg_default;

create index IF not exists idx_feedback_status on public.feedback using btree (status) TABLESPACE pg_default;

create index IF not exists idx_feedback_type on public.feedback using btree (type) TABLESPACE pg_default;
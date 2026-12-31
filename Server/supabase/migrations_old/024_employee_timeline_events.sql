create table public.employee_timeline_events (
  id uuid not null default gen_random_uuid (),
  employee_id uuid not null,
  event_type character varying(50) not null,
  event_subtype character varying(50) null,
  title character varying(255) not null,
  description text null,
  notes text null,
  metadata jsonb null default '{}'::jsonb,
  outcome character varying(50) null,
  priority character varying(20) null default 'normal'::character varying,
  is_private boolean null default false,
  duration integer null,
  event_date timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  created_by uuid null,
  organization_id uuid not null,
  constraint employee_timeline_events_pkey primary key (id),
  constraint employee_timeline_events_created_by_fkey foreign KEY (created_by) references users (id) on delete set null,
  constraint employee_timeline_events_employee_id_fkey foreign KEY (employee_id) references users (id) on delete CASCADE,
  constraint employee_timeline_events_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint employee_timeline_events_event_type_check check (
    (
      (event_type)::text = any (
        (
          array[
            'employee_created'::character varying,
            'employee_joined'::character varying,
            'status_change'::character varying,
            'attendance_checkin'::character varying,
            'attendance_checkout'::character varying,
            'attendance_absent'::character varying,
            'attendance_on_leave'::character varying,
            'leave_request'::character varying,
            'leave_approved'::character varying,
            'leave_rejected'::character varying,
            'leave_cancelled'::character varying,
            'kpi_created'::character varying,
            'kpi_updated'::character varying,
            'kpi_completed'::character varying,
            'appraisal_created'::character varying,
            'appraisal_completed'::character varying,
            'document_uploaded'::character varying,
            'document_expired'::character varying,
            'document_renewed'::character varying,
            'profile_updated'::character varying,
            'onboarding_completed'::character varying,
            'offboarding_initiated'::character varying,
            'offboarding_completed'::character varying,
            'assignment'::character varying,
            'note'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint employee_timeline_events_priority_check check (
    (
      (priority)::text = any (
        (
          array[
            'low'::character varying,
            'normal'::character varying,
            'high'::character varying,
            'urgent'::character varying
          ]
        )::text[]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_employee_timeline_events_employee_id on public.employee_timeline_events using btree (employee_id) TABLESPACE pg_default;

create index IF not exists idx_employee_timeline_events_organization_id on public.employee_timeline_events using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_employee_timeline_events_created_by on public.employee_timeline_events using btree (created_by) TABLESPACE pg_default;

create index IF not exists idx_employee_timeline_events_event_date on public.employee_timeline_events using btree (event_date desc) TABLESPACE pg_default;

create index IF not exists idx_employee_timeline_events_event_type on public.employee_timeline_events using btree (event_type) TABLESPACE pg_default;

create index IF not exists idx_employee_timeline_events_created_at on public.employee_timeline_events using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_employee_timeline_events_employee_date on public.employee_timeline_events using btree (employee_id, event_date desc) TABLESPACE pg_default;

create index IF not exists idx_employee_timeline_events_metadata_gin on public.employee_timeline_events using gin (metadata) TABLESPACE pg_default;

create unique INDEX IF not exists idx_employee_timeline_events_employee_created_unique on public.employee_timeline_events using btree (employee_id) TABLESPACE pg_default
where
  ((event_type)::text = 'employee_created'::text);
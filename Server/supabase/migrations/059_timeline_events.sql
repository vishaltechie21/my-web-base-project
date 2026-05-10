create table public.timeline_events (
  id uuid not null default gen_random_uuid (),
  lead_id text not null,
  event_type character varying(50) not null,
  event_subtype character varying(50) not null,
  title character varying(255) not null,
  description text null,
  metadata jsonb null default '{}'::jsonb,
  outcome character varying(50) null,
  priority character varying(20) null default 'normal'::character varying,
  is_private boolean null default false,
  duration integer null,
  event_date timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  agent_id uuid not null,
  organization_id uuid not null,
  constraint timeline_events_pkey primary key (id),
  constraint timeline_events_agent_id_fkey foreign KEY (agent_id) references users (id) on delete CASCADE,
  constraint timeline_events_lead_id_fkey foreign KEY (lead_id) references leads (id) on delete CASCADE,
  constraint timeline_events_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint timeline_events_priority_check check (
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
  ),
  constraint timeline_events_outcome_check check (
    (
      (outcome)::text = any (
        (
          array[
            'successful'::character varying,
            'unsuccessful'::character varying,
            'no_answer'::character varying,
            'busy'::character varying,
            'voicemail'::character varying,
            'callback_requested'::character varying,
            'not_interested'::character varying,
            'interested'::character varying,
            'follow_up_required'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint timeline_events_event_type_check check (
    (
      (event_type)::text = any (
        (
          array[
            'call'::character varying,
            'email'::character varying,
            'meeting'::character varying,
            'status_change'::character varying,
            'task'::character varying,
            'document'::character varying,
            'assignment'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint timeline_events_event_subtype_check check (
    (
      (event_subtype)::text = any (
        (
          array[
            'inbound_call'::character varying,
            'outbound_call'::character varying,
            'email_sent'::character varying,
            'email_received'::character varying,
            'meeting_scheduled'::character varying,
            'meeting_completed'::character varying,
            'status_updated'::character varying,
            'task_created'::character varying,
            'task_completed'::character varying,
            'document_uploaded'::character varying,
            'lead_assigned'::character varying,
            'lead_reassigned'::character varying
          ]
        )::text[]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_timeline_events_lead_id on public.timeline_events using btree (lead_id) TABLESPACE pg_default;

create index IF not exists idx_timeline_events_agent_id on public.timeline_events using btree (agent_id) TABLESPACE pg_default;

create index IF not exists idx_timeline_events_organization_id on public.timeline_events using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_timeline_events_event_date on public.timeline_events using btree (event_date desc) TABLESPACE pg_default;

create index IF not exists idx_timeline_events_event_type on public.timeline_events using btree (event_type) TABLESPACE pg_default;

create index IF not exists idx_timeline_events_created_at on public.timeline_events using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_timeline_events_task_status on public.timeline_events using btree (((metadata ->> 'task_status'::text))) TABLESPACE pg_default
where
  ((event_type)::text = 'task'::text);

create index IF not exists idx_timeline_events_task_type on public.timeline_events using btree (((metadata ->> 'task_type'::text))) TABLESPACE pg_default
where
  ((event_type)::text = 'task'::text);

create index IF not exists idx_timeline_events_tasks_composite on public.timeline_events using btree (
  lead_id,
  event_type,
  ((metadata ->> 'task_status'::text)),
  ((metadata ->> 'task_type'::text))
) TABLESPACE pg_default
where
  ((event_type)::text = 'task'::text);

create index IF not exists idx_timeline_events_org_tasks on public.timeline_events using btree (
  organization_id,
  event_type,
  ((metadata ->> 'task_status'::text))
) TABLESPACE pg_default
where
  ((event_type)::text = 'task'::text);

create index IF not exists idx_timeline_events_metadata_gin on public.timeline_events using gin (metadata) TABLESPACE pg_default
where
  ((event_type)::text = 'task'::text);

create trigger update_timeline_events_updated_at BEFORE
update on timeline_events for EACH row
execute FUNCTION update_updated_at_column ();
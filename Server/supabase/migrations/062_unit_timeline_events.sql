create table public.unit_timeline_events (
  id uuid not null default gen_random_uuid (),
  plot_id uuid not null,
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
  constraint unit_timeline_events_pkey primary key (id),
  constraint unit_timeline_events_created_by_fkey foreign KEY (created_by) references users (id) on delete set null,
  constraint unit_timeline_events_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint unit_timeline_events_plot_id_fkey foreign KEY (plot_id) references plots (id) on delete CASCADE,
  constraint unit_timeline_events_event_type_check check (
    (
      (event_type)::text = any (
        (
          array[
            'unit_created'::character varying,
            'status_change'::character varying,
            'hold_assigned'::character varying,
            'hold_released'::character varying,
            'hold_expired'::character varying,
            'sold'::character varying,
            'price_updated'::character varying,
            'details_updated'::character varying,
            'assignment'::character varying,
            'note'::character varying,
            'release_requested'::character varying,
            'release_approved'::character varying,
            'release_rejected'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint unit_timeline_events_priority_check check (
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

create index IF not exists idx_unit_timeline_events_plot_id on public.unit_timeline_events using btree (plot_id) TABLESPACE pg_default;

create index IF not exists idx_unit_timeline_events_organization_id on public.unit_timeline_events using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_unit_timeline_events_created_by on public.unit_timeline_events using btree (created_by) TABLESPACE pg_default;

create index IF not exists idx_unit_timeline_events_event_date on public.unit_timeline_events using btree (event_date desc) TABLESPACE pg_default;

create index IF not exists idx_unit_timeline_events_event_type on public.unit_timeline_events using btree (event_type) TABLESPACE pg_default;

create index IF not exists idx_unit_timeline_events_created_at on public.unit_timeline_events using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_unit_timeline_events_plot_date on public.unit_timeline_events using btree (plot_id, event_date desc) TABLESPACE pg_default;

create index IF not exists idx_unit_timeline_events_metadata_gin on public.unit_timeline_events using gin (metadata) TABLESPACE pg_default;

create unique INDEX IF not exists idx_unit_timeline_events_unit_created_unique on public.unit_timeline_events using btree (plot_id) TABLESPACE pg_default
where
  ((event_type)::text = 'unit_created'::text);
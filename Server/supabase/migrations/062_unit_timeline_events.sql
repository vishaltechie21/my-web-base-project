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

-- Create indexes for better query performance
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

-- Populate timeline events for existing plots
-- Create unit_created timeline events for all existing plots
INSERT INTO public.unit_timeline_events (
  plot_id,
  event_type,
  title,
  description,
  created_by,
  organization_id,
  event_date,
  created_at,
  updated_at
)
SELECT 
  p.id as plot_id,
  'unit_created' as event_type,
  'Unit Created' as title,
  CONCAT('Unit ', p.plot_number, ' was created') as description,
  NULL as created_by, -- System generated for existing plots
  proj.organization_id,
  p.created_at as event_date,
  p.created_at,
  p.created_at as updated_at
FROM public.plots p
INNER JOIN public.projects proj ON p.project_id = proj.id
WHERE p.id NOT IN (
  SELECT DISTINCT plot_id 
  FROM public.unit_timeline_events 
  WHERE event_type = 'unit_created'
  AND plot_id IS NOT NULL
);

-- Create status_change timeline events for plots that are not in 'available' status
-- This helps populate timeline for plots that have already been sold, held, etc.
INSERT INTO public.unit_timeline_events (
  plot_id,
  event_type,
  title,
  description,
  metadata,
  created_by,
  organization_id,
  event_date,
  created_at,
  updated_at
)
SELECT 
  p.id as plot_id,
  'status_change' as event_type,
  CASE 
    WHEN p.status = 'sold' THEN 'Unit Sold'
    WHEN p.status = 'hold' THEN 'Unit Put on Hold'
    WHEN p.status = 'strong_hold' THEN 'Unit Put on Strong Hold'
    WHEN p.status = 'registry' THEN 'Unit Registry Completed'
    WHEN p.status = 'resell' THEN 'Unit Available for Resell'
    ELSE 'Status Changed'
  END as title,
  CASE 
    WHEN p.status = 'sold' THEN CONCAT('Unit ', p.plot_number, ' was sold')
    WHEN p.status = 'hold' THEN CONCAT('Unit ', p.plot_number, ' was put on hold')
    WHEN p.status = 'strong_hold' THEN CONCAT('Unit ', p.plot_number, ' was put on strong hold')
    WHEN p.status = 'registry' THEN CONCAT('Unit ', p.plot_number, ' registry was completed')
    WHEN p.status = 'resell' THEN CONCAT('Unit ', p.plot_number, ' is available for resell')
    ELSE CONCAT('Unit ', p.plot_number, ' status changed to ', p.status)
  END as description,
  jsonb_build_object(
    'new_status', p.status,
    'previous_status', 'available',
    'sold_to', p.sold_to,
    'sold_by', p.sold_by,
    'sold_date', p.sold_date,
    'registry_date', p.registry_date,
    'expected_registry_date', p.expected_registry_date,
    'registry_name', p.registry_name,
    'hold_by', p.hold_by,
    'hold_valid_till', p.hold_valid_till,
    'backfilled', true
  ) as metadata,
  NULL as created_by, -- System generated for existing plots
  proj.organization_id,
  COALESCE(p.sold_date::timestamp with time zone, p.updated_at) as event_date,
  NOW() as created_at,
  NOW() as updated_at
FROM public.plots p
INNER JOIN public.projects proj ON p.project_id = proj.id
WHERE p.status != 'available' 
AND p.id NOT IN (
  SELECT DISTINCT plot_id 
  FROM public.unit_timeline_events 
  WHERE event_type IN ('status_change', 'sold', 'hold_assigned')
  AND plot_id IS NOT NULL
);
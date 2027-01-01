-- 056_unit_timeline_events.sql
-- CRM: table unit_timeline_events

BEGIN;

CREATE TABLE IF NOT EXISTS public.unit_timeline_events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  plot_id uuid NOT NULL,
  event_type varchar(50) NOT NULL,
  event_subtype varchar(50),
  title varchar(255) NOT NULL,
  description text,
  notes text,
  metadata jsonb DEFAULT '{}'::jsonb,
  outcome varchar(50),
  priority varchar(20) DEFAULT 'normal',
  is_private boolean DEFAULT false,
  duration integer,
  event_date timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  created_by uuid,
  organization_id uuid NOT NULL,
  CONSTRAINT unit_timeline_events_pkey PRIMARY KEY (id),
  CONSTRAINT unit_timeline_events_event_type_check CHECK (event_type IN (
    'unit_created', 'status_change', 'hold_assigned', 'hold_released', 'hold_expired', 'sold',
    'price_updated', 'details_updated', 'assignment', 'note', 'release_requested',
    'release_approved', 'release_rejected'
  )),
  CONSTRAINT unit_timeline_events_priority_check CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  CONSTRAINT unit_timeline_events_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT unit_timeline_events_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT unit_timeline_events_plot_id_fkey FOREIGN KEY (plot_id) REFERENCES public.plots(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_plot_id ON public.unit_timeline_events (plot_id);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_organization_id ON public.unit_timeline_events (organization_id);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_created_by ON public.unit_timeline_events (created_by);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_event_date ON public.unit_timeline_events (event_date DESC);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_event_type ON public.unit_timeline_events (event_type);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_created_at ON public.unit_timeline_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_plot_date ON public.unit_timeline_events (plot_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_unit_timeline_events_metadata_gin ON public.unit_timeline_events USING gin (metadata);
CREATE UNIQUE INDEX IF NOT EXISTS idx_unit_timeline_events_unit_created_unique ON public.unit_timeline_events (plot_id)
  WHERE event_type = 'unit_created';

COMMIT;

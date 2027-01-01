-- 053_timeline_events.sql
-- CRM: table timeline_events

BEGIN;

CREATE TABLE IF NOT EXISTS public.timeline_events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  lead_id text,
  event_type varchar(50) NOT NULL,
  event_subtype varchar(50) NOT NULL,
  title varchar(255) NOT NULL,
  description text,
  metadata jsonb DEFAULT '{}'::jsonb,
  outcome varchar(50),
  priority varchar(20) DEFAULT 'normal',
  is_private boolean DEFAULT false,
  duration integer,
  event_date timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  agent_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  entity_type varchar(30) NOT NULL DEFAULT 'lead',
  CONSTRAINT timeline_events_pkey PRIMARY KEY (id),
  CONSTRAINT timeline_events_priority_check CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  CONSTRAINT timeline_events_outcome_check CHECK (outcome IN (
    'successful', 'unsuccessful', 'no_answer', 'busy', 'voicemail', 'callback_requested',
    'not_interested', 'interested', 'follow_up_required'
  )),
  CONSTRAINT timeline_events_event_subtype_check CHECK (event_subtype IN (
    'inbound_call', 'outbound_call', 'email_sent', 'email_received', 'meeting_scheduled',
    'meeting_completed', 'status_updated', 'task_created', 'task_completed', 'document_uploaded',
    'lead_assigned', 'lead_reassigned', 'whatsapp_sent', 'whatsapp_received', 'lead_created',
    'stage_updated', 'stage_completed', 'stage_skipped', 'details_updated', 'recruitment_completed',
    'recruitment_rejected'
  )),
  CONSTRAINT timeline_events_event_type_check CHECK (event_type IN (
    'call', 'email', 'meeting', 'status_change', 'task', 'document', 'assignment', 'whatsapp'
  )),
  CONSTRAINT timeline_events_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT timeline_events_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_timeline_events_lead_id ON public.timeline_events (lead_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_agent_id ON public.timeline_events (agent_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_organization_id ON public.timeline_events (organization_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_event_date ON public.timeline_events (event_date DESC);
CREATE INDEX IF NOT EXISTS idx_timeline_events_event_type ON public.timeline_events (event_type);
CREATE INDEX IF NOT EXISTS idx_timeline_events_created_at ON public.timeline_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_timeline_events_task_status ON public.timeline_events (((metadata ->> 'task_status'::text)))
  WHERE event_type = 'task';
CREATE INDEX IF NOT EXISTS idx_timeline_events_task_type ON public.timeline_events (((metadata ->> 'task_type'::text)))
  WHERE event_type = 'task';
CREATE INDEX IF NOT EXISTS idx_timeline_events_tasks_composite ON public.timeline_events (lead_id, event_type, ((metadata ->> 'task_status'::text)), ((metadata ->> 'task_type'::text)))
  WHERE event_type = 'task';
CREATE INDEX IF NOT EXISTS idx_timeline_events_org_tasks ON public.timeline_events (organization_id, event_type, ((metadata ->> 'task_status'::text)))
  WHERE event_type = 'task';
CREATE INDEX IF NOT EXISTS idx_timeline_events_metadata_gin ON public.timeline_events USING gin (metadata)
  WHERE event_type = 'task';
CREATE INDEX IF NOT EXISTS idx_timeline_events_entity_type ON public.timeline_events (entity_type);
CREATE INDEX IF NOT EXISTS idx_timeline_events_entity_lookup ON public.timeline_events (lead_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_timeline_tasks_org_created ON public.timeline_events (organization_id, created_at DESC)
  WHERE event_type = 'task';
CREATE INDEX IF NOT EXISTS idx_timeline_tasks_agent_created ON public.timeline_events (agent_id, created_at DESC)
  WHERE event_type = 'task';
CREATE INDEX IF NOT EXISTS idx_timeline_tasks_assigned_to ON public.timeline_events (((metadata ->> 'assigned_to'::text)))
  WHERE event_type = 'task';

CREATE OR REPLACE TRIGGER update_timeline_events_updated_at BEFORE UPDATE ON public.timeline_events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMIT;

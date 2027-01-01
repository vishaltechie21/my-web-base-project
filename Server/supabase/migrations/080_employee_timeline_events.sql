-- 080_employee_timeline_events.sql
-- HRMS: table employee_timeline_events

BEGIN;

CREATE TABLE IF NOT EXISTS public.employee_timeline_events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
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
  CONSTRAINT employee_timeline_events_pkey PRIMARY KEY (id),
  CONSTRAINT employee_timeline_events_event_type_check CHECK (event_type IN (
    'employee_created', 'employee_joined', 'status_change', 'attendance_checkin',
    'attendance_checkout', 'attendance_absent', 'attendance_on_leave', 'leave_request',
    'leave_approved', 'leave_rejected', 'leave_cancelled', 'kpi_created', 'kpi_updated',
    'kpi_completed', 'appraisal_created', 'appraisal_completed', 'document_uploaded',
    'document_expired', 'document_renewed', 'profile_updated', 'onboarding_completed',
    'offboarding_initiated', 'offboarding_completed', 'assignment', 'note'
  )),
  CONSTRAINT employee_timeline_events_priority_check CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  CONSTRAINT employee_timeline_events_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT employee_timeline_events_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT employee_timeline_events_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_employee_id ON public.employee_timeline_events (employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_organization_id ON public.employee_timeline_events (organization_id);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_created_by ON public.employee_timeline_events (created_by);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_event_date ON public.employee_timeline_events (event_date DESC);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_event_type ON public.employee_timeline_events (event_type);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_created_at ON public.employee_timeline_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_employee_date ON public.employee_timeline_events (employee_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_employee_timeline_events_metadata_gin ON public.employee_timeline_events USING gin (metadata);
CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_timeline_events_employee_created_unique ON public.employee_timeline_events (employee_id)
  WHERE event_type = 'employee_created';

COMMIT;

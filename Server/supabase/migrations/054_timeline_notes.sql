-- 054_timeline_notes.sql
-- CRM: table timeline_notes

BEGIN;

CREATE TABLE IF NOT EXISTS public.timeline_notes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL,
  content text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  is_private boolean DEFAULT false,
  CONSTRAINT timeline_notes_pkey PRIMARY KEY (id),
  CONSTRAINT timeline_notes_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT timeline_notes_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.timeline_events(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_timeline_notes_event_id ON public.timeline_notes (event_id);
CREATE INDEX IF NOT EXISTS idx_timeline_notes_created_by ON public.timeline_notes (created_by);
CREATE INDEX IF NOT EXISTS idx_timeline_notes_created_at ON public.timeline_notes (created_at DESC);

CREATE OR REPLACE TRIGGER update_timeline_notes_updated_at BEFORE UPDATE ON public.timeline_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMIT;

-- 034_feedback.sql
-- CRM: table feedback

BEGIN;

CREATE TABLE IF NOT EXISTS public.feedback (
  id uuid NOT NULL DEFAULT extensions.uuid_generate_v4(),
  organization_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  recipient_type public.feedback_recipient_type NOT NULL,
  recipient_id uuid,
  title text NOT NULL,
  description text NOT NULL,
  type public.feedback_type NOT NULL,
  priority public.feedback_priority NOT NULL DEFAULT 'medium',
  status public.feedback_status NOT NULL DEFAULT 'new',
  is_anonymous boolean DEFAULT false,
  attachments jsonb DEFAULT '[]'::jsonb,
  messages jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  rating integer,
  sender_type text DEFAULT 'client',
  metadata jsonb,
  CONSTRAINT feedback_pkey PRIMARY KEY (id),
  CONSTRAINT feedback_rating_check CHECK (rating >= 1 AND rating <= 5)
);

CREATE INDEX IF NOT EXISTS idx_feedback_org_id ON public.feedback (organization_id);
CREATE INDEX IF NOT EXISTS idx_feedback_sender_id ON public.feedback (sender_id);
CREATE INDEX IF NOT EXISTS idx_feedback_recipient_id ON public.feedback (recipient_id);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON public.feedback (status);
CREATE INDEX IF NOT EXISTS idx_feedback_type ON public.feedback (type);

COMMIT;

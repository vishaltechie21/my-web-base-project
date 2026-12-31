-- 016_support_ticket_messages.sql
-- Core: table support_ticket_messages

BEGIN;

CREATE TABLE IF NOT EXISTS public.support_ticket_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,
  user_id uuid NOT NULL,
  message text NOT NULL,
  attachments jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  is_internal boolean DEFAULT false,
  CONSTRAINT support_ticket_messages_pkey PRIMARY KEY (id),
  CONSTRAINT support_ticket_messages_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  CONSTRAINT support_ticket_messages_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_id ON public.support_ticket_messages (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_user_id ON public.support_ticket_messages (user_id);

COMMENT ON TABLE public.support_ticket_messages IS 'Messages/conversation within support tickets';
COMMENT ON COLUMN public.support_ticket_messages.ticket_id IS 'Reference to the parent support ticket';
COMMENT ON COLUMN public.support_ticket_messages.user_id IS 'User who sent the message';
COMMENT ON COLUMN public.support_ticket_messages.message IS 'Message content';
COMMENT ON COLUMN public.support_ticket_messages.is_internal IS 'Internal notes visible only to assignee (not implemented in UI yet)';

COMMIT;

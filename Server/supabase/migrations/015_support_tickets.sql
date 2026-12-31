-- 015_support_tickets.sql
-- Core: table support_tickets

BEGIN;

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_number varchar(50) NOT NULL,
  subject varchar(255) NOT NULL,
  description text,
  status public.ticket_status DEFAULT 'pending',
  priority public.ticket_priority DEFAULT 'medium',
  -- User relationships
  created_by uuid NOT NULL,
  assigned_to uuid NOT NULL,
  organization_id uuid,
  -- Metadata
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  resolved_at timestamptz,
  closed_at timestamptz,
  deadline timestamptz,
  -- Additional fields
  tags text[] DEFAULT '{}'::text[],
  attachments jsonb DEFAULT '[]'::jsonb,
  image_urls jsonb DEFAULT '[]'::jsonb,
  video_url varchar(500),
  CONSTRAINT support_tickets_pkey PRIMARY KEY (id),
  CONSTRAINT support_tickets_ticket_number_key UNIQUE (ticket_number),
  CONSTRAINT ticket_number_format CHECK (ticket_number ~ '^TKT-[0-9]{8}-[0-9]{3}$'),
  CONSTRAINT support_tickets_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT support_tickets_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT support_tickets_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_created_by ON public.support_tickets (created_by);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned_to ON public.support_tickets (assigned_to);
CREATE INDEX IF NOT EXISTS idx_support_tickets_organization ON public.support_tickets (organization_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets (status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at ON public.support_tickets (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_ticket_number ON public.support_tickets (ticket_number);

COMMENT ON TABLE public.support_tickets IS 'Support tickets created by users for parent, grandparent, children, or descendants';
COMMENT ON COLUMN public.support_tickets.ticket_number IS 'Unique ticket number in format TKT-YYYYMMDD-XXX';
COMMENT ON COLUMN public.support_tickets.status IS 'Ticket status: pending, read, in_progress, resolved, closed, cancelled';
COMMENT ON COLUMN public.support_tickets.priority IS 'Ticket priority: low, medium, high, urgent';
COMMENT ON COLUMN public.support_tickets.created_by IS 'User who created the ticket';
COMMENT ON COLUMN public.support_tickets.assigned_to IS 'User to whom the ticket is assigned';
COMMENT ON COLUMN public.support_tickets.deadline IS 'Deadline for resolving the ticket, set when status changes to in_progress';

COMMIT;

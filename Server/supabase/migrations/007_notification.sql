-- 007_notification.sql
-- Core: table notification

BEGIN;

CREATE TABLE IF NOT EXISTS public.notification (
  id serial NOT NULL,
  user_id uuid NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  type public.crm_notification_type NOT NULL,
  priority public.crm_notification_priority NOT NULL DEFAULT 'normal',
  read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  send_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  lead_id text,
  organization_id uuid,
  action_type text,
  metadata jsonb DEFAULT '{}'::jsonb,
  channels text[] DEFAULT ARRAY['in_app'],
  sent_at timestamptz,
  delivery_status public.crm_notification_delivery_status NOT NULL DEFAULT 'pending',
  CONSTRAINT notification_pkey PRIMARY KEY (id),
  CONSTRAINT notification_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE,
  CONSTRAINT notification_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT notification_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notification_user_id ON public.notification (user_id);
CREATE INDEX IF NOT EXISTS idx_notification_organization_id ON public.notification (organization_id);
CREATE INDEX IF NOT EXISTS idx_notification_lead_id ON public.notification (lead_id);
CREATE INDEX IF NOT EXISTS idx_notification_type ON public.notification (type);
CREATE INDEX IF NOT EXISTS idx_notification_read ON public.notification (read);
CREATE INDEX IF NOT EXISTS idx_notification_created_at ON public.notification (created_at);
CREATE INDEX IF NOT EXISTS idx_notification_priority ON public.notification (priority);
CREATE INDEX IF NOT EXISTS idx_notification_delivery_status ON public.notification (delivery_status);

COMMIT;

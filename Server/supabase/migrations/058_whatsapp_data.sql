-- 058_whatsapp_data.sql
-- CRM: table whatsapp_data

BEGIN;

CREATE TABLE IF NOT EXISTS public.whatsapp_data (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid,
  phone_number text NOT NULL,
  is_chat_added boolean DEFAULT false,
  approved_template_name text,
  template_status text,
  last_message_sent_at timestamptz,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT whatsapp_data_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_data_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_data_org_id ON public.whatsapp_data (organization_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_data_phone ON public.whatsapp_data (phone_number);

COMMIT;

-- 059_whatsapp_workflows.sql
-- CRM: table whatsapp_workflows

BEGIN;

CREATE TABLE IF NOT EXISTS public.whatsapp_workflows (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid,
  name text NOT NULL,
  trigger_type text NOT NULL,
  is_active boolean DEFAULT true,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT whatsapp_workflows_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_workflows_trigger_type_check CHECK (trigger_type IN ('new_lead', 'direct_message', 'scheduler')),
  CONSTRAINT whatsapp_workflows_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_workflows_org_id ON public.whatsapp_workflows (organization_id);

COMMIT;

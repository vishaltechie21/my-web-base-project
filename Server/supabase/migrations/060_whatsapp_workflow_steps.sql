-- 060_whatsapp_workflow_steps.sql
-- CRM: table whatsapp_workflow_steps

BEGIN;

CREATE TABLE IF NOT EXISTS public.whatsapp_workflow_steps (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  workflow_id uuid,
  template_name text NOT NULL,
  step_order integer NOT NULL,
  delay_minutes integer DEFAULT 0,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT whatsapp_workflow_steps_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_workflow_steps_workflow_id_fkey FOREIGN KEY (workflow_id) REFERENCES public.whatsapp_workflows(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_workflow_steps_workflow_id ON public.whatsapp_workflow_steps (workflow_id);

COMMIT;

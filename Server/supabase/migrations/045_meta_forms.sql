-- 045_meta_forms.sql
-- CRM: table meta_forms

BEGIN;

CREATE TABLE IF NOT EXISTS public.meta_forms (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid,
  meta_config_id uuid,
  form_id text NOT NULL,
  form_name text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  assignment_rule uuid,
  CONSTRAINT meta_forms_pkey PRIMARY KEY (id),
  CONSTRAINT meta_forms_organization_id_form_id_key UNIQUE (organization_id, form_id),
  CONSTRAINT check_form_name_not_empty CHECK (length(TRIM(BOTH FROM form_name)) > 0),
  CONSTRAINT check_status CHECK (status IN ('active', 'inactive', 'paused')),
  CONSTRAINT check_form_id_not_empty CHECK (length(TRIM(BOTH FROM form_id)) > 0),
  CONSTRAINT meta_forms_meta_config_id_fkey FOREIGN KEY (meta_config_id) REFERENCES public.meta_webhook_config(id) ON DELETE CASCADE,
  CONSTRAINT meta_forms_assignment_rule_fkey FOREIGN KEY (assignment_rule) REFERENCES public.assignment_rules(id) ON DELETE SET NULL,
  CONSTRAINT meta_forms_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_meta_forms_config_id ON public.meta_forms (meta_config_id);
CREATE INDEX IF NOT EXISTS idx_meta_forms_org_id ON public.meta_forms (organization_id);
CREATE INDEX IF NOT EXISTS idx_meta_forms_form_id ON public.meta_forms (form_id);
CREATE INDEX IF NOT EXISTS idx_meta_forms_status ON public.meta_forms (status);
CREATE INDEX IF NOT EXISTS idx_meta_forms_assignment_rule ON public.meta_forms (assignment_rule);

COMMIT;

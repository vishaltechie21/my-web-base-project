-- 074_kpi_templates.sql
-- HRMS: table kpi_templates

BEGIN;

CREATE TABLE IF NOT EXISTS public.kpi_templates (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  category text,
  target_value numeric(12,2),
  unit text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kpi_templates_pkey PRIMARY KEY (id),
  CONSTRAINT kpi_templates_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_kpi_templates_organization_id ON public.kpi_templates (organization_id);
CREATE INDEX IF NOT EXISTS idx_kpi_templates_is_active ON public.kpi_templates (is_active)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_kpi_templates_category ON public.kpi_templates (category)
  WHERE category IS NOT NULL;

COMMIT;

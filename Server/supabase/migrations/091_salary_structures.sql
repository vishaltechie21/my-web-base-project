-- 091_salary_structures.sql
-- HRMS: table salary_structures

BEGIN;

CREATE TABLE IF NOT EXISTS public.salary_structures (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  components jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT salary_structures_pkey PRIMARY KEY (id),
  CONSTRAINT salary_structures_org_name_key UNIQUE (organization_id, name),
  CONSTRAINT salary_structures_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_salary_structures_org ON public.salary_structures (organization_id);

CREATE OR REPLACE TRIGGER trg_salary_structures_updated_at BEFORE UPDATE ON public.salary_structures
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

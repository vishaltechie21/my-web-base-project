-- 104_departments.sql
-- HRMS: table departments

BEGIN;

CREATE TABLE IF NOT EXISTS public.departments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  department_type text NOT NULL DEFAULT 'non_calling',
  role_category text,
  capacity integer DEFAULT 0,
  current_strength integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  organization_id uuid,
  CONSTRAINT departments_pkey PRIMARY KEY (id),
  CONSTRAINT departments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_departments_company_name ON public.departments (organization_id, lower(btrim(name)));

ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.departments FROM anon, authenticated;
GRANT ALL ON public.departments TO service_role;

COMMIT;

-- 003_projects.sql
-- CRM: table projects

BEGIN;

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  address text NOT NULL,
  number_of_plots integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_hidden boolean DEFAULT false,
  logo_url text,
  CONSTRAINT projects_pkey PRIMARY KEY (id),
  CONSTRAINT projects_number_of_plots_check CHECK (number_of_plots > 0),
  CONSTRAINT projects_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_projects_organization_id ON public.projects (organization_id);

COMMIT;

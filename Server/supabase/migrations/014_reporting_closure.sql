-- 014_reporting_closure.sql
-- Core: table reporting_closure

BEGIN;

CREATE TABLE IF NOT EXISTS public.reporting_closure (
  organization_id uuid NOT NULL,
  ancestor_id uuid NOT NULL,
  descendant_id uuid NOT NULL,
  depth integer NOT NULL DEFAULT 0,
  CONSTRAINT reporting_closure_pkey PRIMARY KEY (organization_id, ancestor_id, descendant_id),
  CONSTRAINT reporting_closure_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE,
  CONSTRAINT reporting_closure_ancestor_id_fkey FOREIGN KEY (ancestor_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT reporting_closure_descendant_id_fkey FOREIGN KEY (descendant_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_reporting_closure_descendant ON public.reporting_closure (organization_id, descendant_id);

COMMIT;

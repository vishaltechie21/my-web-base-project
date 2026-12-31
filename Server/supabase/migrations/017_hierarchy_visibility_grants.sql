-- 017_hierarchy_visibility_grants.sql
-- Core: table hierarchy_visibility_grants

BEGIN;

CREATE TABLE IF NOT EXISTS public.hierarchy_visibility_grants (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  viewer_id uuid NOT NULL,
  anchor_id uuid NOT NULL,
  include_subtree boolean NOT NULL DEFAULT true,
  granted_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hierarchy_visibility_grants_pkey PRIMARY KEY (id),
  CONSTRAINT hierarchy_visibility_grants_viewer_anchor_key UNIQUE (organization_id, viewer_id, anchor_id),
  CONSTRAINT hierarchy_visibility_grants_no_self CHECK (viewer_id <> anchor_id),
  CONSTRAINT hierarchy_visibility_grants_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE,
  CONSTRAINT hierarchy_visibility_grants_viewer_id_fkey FOREIGN KEY (viewer_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hierarchy_visibility_grants_anchor_id_fkey FOREIGN KEY (anchor_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hierarchy_visibility_grants_granted_by_fkey FOREIGN KEY (granted_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hierarchy_visibility_grants_viewer ON public.hierarchy_visibility_grants (organization_id, viewer_id);
CREATE INDEX IF NOT EXISTS idx_hierarchy_visibility_grants_anchor ON public.hierarchy_visibility_grants (organization_id, anchor_id);

COMMIT;

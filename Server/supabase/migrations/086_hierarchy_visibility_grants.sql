-- Delegated hierarchy visibility: users who are not structural supervisors can still
-- see team members (and their leads, attendance, leaves, etc.) when granted.
-- Actions remain governed by permissions — not hardcoded read-only.

CREATE TABLE IF NOT EXISTS public.hierarchy_visibility_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  anchor_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  include_subtree boolean NOT NULL DEFAULT true,
  granted_by uuid NULL REFERENCES public.users (id) ON DELETE SET NULL,
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hierarchy_visibility_grants_viewer_anchor_key UNIQUE (organization_id, viewer_id, anchor_id),
  CONSTRAINT hierarchy_visibility_grants_no_self CHECK (viewer_id <> anchor_id)
);

CREATE INDEX IF NOT EXISTS idx_hierarchy_visibility_grants_viewer
  ON public.hierarchy_visibility_grants (organization_id, viewer_id);

CREATE INDEX IF NOT EXISTS idx_hierarchy_visibility_grants_anchor
  ON public.hierarchy_visibility_grants (organization_id, anchor_id);

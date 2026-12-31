-- 078_onboarding_checklists.sql
-- HRMS: table onboarding_checklists

BEGIN;

CREATE TABLE IF NOT EXISTS public.onboarding_checklists (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT onboarding_checklists_pkey PRIMARY KEY (id),
  CONSTRAINT onboarding_checklists_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_onboarding_checklists_organization_id ON public.onboarding_checklists (organization_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_checklists_is_default ON public.onboarding_checklists (is_default)
  WHERE is_default = true;

CREATE OR REPLACE TRIGGER trg_onboarding_checklists_touch_updated_at BEFORE UPDATE ON public.onboarding_checklists
  FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

COMMIT;

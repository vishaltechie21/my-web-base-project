-- 088_recruitment_stage_configs.sql
-- HRMS: table recruitment_stage_configs

BEGIN;

CREATE TABLE IF NOT EXISTS public.recruitment_stage_configs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  stage_name text NOT NULL,
  stage_order integer NOT NULL,
  is_mandatory boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recruitment_stage_configs_pkey PRIMARY KEY (id),
  CONSTRAINT recruitment_stage_configs_unique_order UNIQUE (organization_id, stage_order),
  CONSTRAINT recruitment_stage_configs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_recruitment_stage_configs_org ON public.recruitment_stage_configs (organization_id);

COMMIT;

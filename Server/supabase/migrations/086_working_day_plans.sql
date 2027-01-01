-- 086_working_day_plans.sql
-- HRMS: table working_day_plans

BEGIN;

CREATE TABLE IF NOT EXISTS public.working_day_plans (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  plan_name text NOT NULL,
  -- 0=Sun,1=Mon,...,6=Sat
  working_days integer[] NOT NULL DEFAULT '{1,2,3,4,5,6}'::integer[],
  created_by uuid NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT working_day_plans_pkey PRIMARY KEY (id),
  CONSTRAINT working_day_plans_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT working_day_plans_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);

CREATE INDEX IF NOT EXISTS idx_working_day_plans_org ON public.working_day_plans (organization_id);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_working_day_plan_id_fkey' AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_working_day_plan_id_fkey FOREIGN KEY (working_day_plan_id) REFERENCES public.working_day_plans(id) ON DELETE SET NULL;
  END IF;
END $$;

COMMIT;

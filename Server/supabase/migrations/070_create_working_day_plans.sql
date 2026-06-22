-- Create working_day_plans table
CREATE TABLE IF NOT EXISTS public.working_day_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_name TEXT NOT NULL,
  working_days INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5,6}', -- 0=Sun,1=Mon,...,6=Sat
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Add working_day_plan_id to users table (mirrors shift_id pattern)
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS working_day_plan_id UUID;

-- Add the foreign key constraint explicitly since the column already exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_working_day_plan_id_fkey'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_working_day_plan_id_fkey
      FOREIGN KEY (working_day_plan_id)
      REFERENCES public.working_day_plans(id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- Index for fast lookup by organization
CREATE INDEX IF NOT EXISTS idx_working_day_plans_org ON public.working_day_plans(organization_id);

-- Index for fast lookup of employees by plan
CREATE INDEX IF NOT EXISTS idx_users_working_day_plan ON public.users(working_day_plan_id);

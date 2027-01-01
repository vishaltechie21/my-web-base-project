-- 008_subscription_plans.sql
-- Core: table subscription_plans

BEGIN;

CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id uuid NOT NULL DEFAULT extensions.uuid_generate_v4(),
  plan_name text NOT NULL,
  price numeric DEFAULT 0,
  max_active_listings integer NOT NULL,
  duration_days integer NOT NULL,
  status text NOT NULL DEFAULT 'active',
  features jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT subscription_plans_pkey PRIMARY KEY (id),
  CONSTRAINT subscription_plans_status_check CHECK (status IN ('active', 'inactive'))
);

CREATE INDEX IF NOT EXISTS idx_subscription_plans_status ON public.subscription_plans (status);

COMMIT;

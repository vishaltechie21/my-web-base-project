-- 019_org_subscriptions.sql
-- Core: table org_subscriptions

BEGIN;

CREATE TABLE IF NOT EXISTS public.org_subscriptions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  plan_template_id uuid NOT NULL,
  subscription_type text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  included_modules text[] NOT NULL DEFAULT ARRAY[]::text[],
  addon_modules text[] NOT NULL DEFAULT ARRAY[]::text[],
  effective_modules text[] NOT NULL DEFAULT ARRAY[]::text[],
  start_date timestamptz NOT NULL DEFAULT now(),
  end_date timestamptz NOT NULL,
  grace_period_days integer NOT NULL DEFAULT 0,
  grace_end_date timestamptz,
  total_price numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_by uuid,
  last_modified_by uuid,
  frozen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT org_subscriptions_pkey PRIMARY KEY (id),
  CONSTRAINT org_subscriptions_one_per_org UNIQUE (organization_id),
  CONSTRAINT org_subscriptions_subscription_type_check CHECK (subscription_type IN ('trial', 'subscription')),
  CONSTRAINT org_subscriptions_status_check CHECK (status IN ('active', 'expired', 'grace', 'frozen', 'cancelled')),
  CONSTRAINT org_subscriptions_total_price_nonnegative CHECK (total_price >= 0),
  CONSTRAINT org_subscriptions_grace_nonnegative CHECK (grace_period_days >= 0),
  CONSTRAINT org_subscriptions_date_order CHECK (end_date > start_date),
  CONSTRAINT org_subscriptions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT org_subscriptions_plan_template_id_fkey FOREIGN KEY (plan_template_id) REFERENCES public.subscription_catalog(id),
  CONSTRAINT org_subscriptions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT org_subscriptions_last_modified_by_fkey FOREIGN KEY (last_modified_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_org ON public.org_subscriptions (organization_id);
CREATE INDEX IF NOT EXISTS idx_org_subscriptions_status ON public.org_subscriptions (status);
CREATE INDEX IF NOT EXISTS idx_org_subscriptions_end_date ON public.org_subscriptions (end_date);
CREATE INDEX IF NOT EXISTS idx_org_subscriptions_effective_modules ON public.org_subscriptions USING gin (effective_modules);

CREATE OR REPLACE TRIGGER set_org_subscriptions_updated_at BEFORE UPDATE ON public.org_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_subscription_v2_updated_at();

COMMIT;

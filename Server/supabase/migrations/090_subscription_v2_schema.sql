CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.subscription_plan_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  base_price numeric(12, 2) NOT NULL DEFAULT 0,
  included_modules text[] NOT NULL DEFAULT ARRAY[]::text[],
  max_users integer NOT NULL DEFAULT 0,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_plan_templates_base_price_nonnegative CHECK (base_price >= 0),
  CONSTRAINT subscription_plan_templates_max_users_nonnegative CHECK (max_users >= 0)
);

CREATE TABLE IF NOT EXISTS public.subscription_addon_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_key text NOT NULL UNIQUE,
  display_name text NOT NULL,
  description text,
  price numeric(12, 2) NOT NULL DEFAULT 0,
  icon text,
  category text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_addon_modules_price_nonnegative CHECK (price >= 0)
);

CREATE TABLE IF NOT EXISTS public.org_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_template_id uuid NOT NULL REFERENCES public.subscription_plan_templates(id),
  subscription_type text NOT NULL CHECK (subscription_type IN ('trial', 'subscription')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'grace', 'frozen', 'cancelled')),
  included_modules text[] NOT NULL DEFAULT ARRAY[]::text[],
  addon_modules text[] NOT NULL DEFAULT ARRAY[]::text[],
  effective_modules text[] NOT NULL DEFAULT ARRAY[]::text[],
  start_date timestamptz NOT NULL DEFAULT now(),
  end_date timestamptz NOT NULL,
  grace_period_days integer NOT NULL DEFAULT 0,
  grace_end_date timestamptz,
  total_price numeric(12, 2) NOT NULL DEFAULT 0,
  notes text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  last_modified_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  frozen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT org_subscriptions_one_per_org UNIQUE (organization_id),
  CONSTRAINT org_subscriptions_total_price_nonnegative CHECK (total_price >= 0),
  CONSTRAINT org_subscriptions_grace_nonnegative CHECK (grace_period_days >= 0),
  CONSTRAINT org_subscriptions_date_order CHECK (end_date > start_date)
);

CREATE TABLE IF NOT EXISTS public.org_subscription_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_subscription_id uuid REFERENCES public.org_subscriptions(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN (
    'created',
    'renewed',
    'upgraded',
    'downgraded',
    'addon_added',
    'addon_removed',
    'expired',
    'grace_started',
    'frozen',
    'reactivated',
    'cancelled'
  )),
  old_plan_template_id uuid REFERENCES public.subscription_plan_templates(id) ON DELETE SET NULL,
  new_plan_template_id uuid REFERENCES public.subscription_plan_templates(id) ON DELETE SET NULL,
  old_modules text[],
  new_modules text[],
  old_end_date timestamptz,
  new_end_date timestamptz,
  performed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.org_subscription_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_type text NOT NULL CHECK (request_type IN ('upgrade', 'downgrade', 'add_module', 'remove_module', 'renew', 'custom')),
  requested_plan_template_id uuid REFERENCES public.subscription_plan_templates(id) ON DELETE SET NULL,
  requested_modules text[] NOT NULL DEFAULT ARRAY[]::text[],
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_response text,
  responded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_plan_templates_active_order
  ON public.subscription_plan_templates (is_active, display_order);

CREATE INDEX IF NOT EXISTS idx_subscription_addon_modules_active_category
  ON public.subscription_addon_modules (is_active, category);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_org
  ON public.org_subscriptions (organization_id);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_status
  ON public.org_subscriptions (status);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_end_date
  ON public.org_subscriptions (end_date);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_effective_modules
  ON public.org_subscriptions USING gin (effective_modules);

CREATE INDEX IF NOT EXISTS idx_sub_history_org
  ON public.org_subscription_history (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sub_requests_org
  ON public.org_subscription_requests (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sub_requests_status
  ON public.org_subscription_requests (status, created_at DESC);

CREATE OR REPLACE FUNCTION public.set_subscription_v2_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_subscription_plan_templates_updated_at ON public.subscription_plan_templates;
CREATE TRIGGER set_subscription_plan_templates_updated_at
  BEFORE UPDATE ON public.subscription_plan_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_subscription_v2_updated_at();

DROP TRIGGER IF EXISTS set_subscription_addon_modules_updated_at ON public.subscription_addon_modules;
CREATE TRIGGER set_subscription_addon_modules_updated_at
  BEFORE UPDATE ON public.subscription_addon_modules
  FOR EACH ROW EXECUTE FUNCTION public.set_subscription_v2_updated_at();

DROP TRIGGER IF EXISTS set_org_subscriptions_updated_at ON public.org_subscriptions;
CREATE TRIGGER set_org_subscriptions_updated_at
  BEFORE UPDATE ON public.org_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_subscription_v2_updated_at();



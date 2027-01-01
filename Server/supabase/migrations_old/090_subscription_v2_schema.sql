CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.subscription_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type text NOT NULL CHECK (item_type IN ('plan', 'addon')),
  key text NOT NULL UNIQUE,          -- slug for plans, module_key for addons
  name text NOT NULL,                -- name for plans, display_name for addons
  description text,
  price numeric(12, 2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Plan-specific fields (null/empty for addons)
  included_modules text[] DEFAULT ARRAY[]::text[],
  max_users integer DEFAULT 0,
  display_order integer DEFAULT 0,
  
  -- Addon-specific fields (null for plans)
  category text,
  icon text,
  
  CONSTRAINT subscription_catalog_price_nonnegative CHECK (price >= 0),
  CONSTRAINT subscription_catalog_max_users_nonnegative CHECK (max_users >= 0),
  CONSTRAINT subscription_catalog_category_check CHECK (category IS NULL OR category IN ('crm', 'hrms', 'integration'))
);

CREATE TABLE IF NOT EXISTS public.org_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_template_id uuid NOT NULL REFERENCES public.subscription_catalog(id),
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

CREATE TABLE IF NOT EXISTS public.subscription_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  transaction_type text NOT NULL CHECK (transaction_type IN ('create', 'renew', 'upgrade', 'downgrade', 'addon_add', 'addon_remove', 'expire', 'grace_start', 'freeze', 'reactivate', 'cancel')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  old_state jsonb DEFAULT NULL,
  new_state jsonb DEFAULT NULL,
  message text,
  admin_response text,
  performed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_catalog_type_active
  ON public.subscription_catalog (item_type, is_active, display_order);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_org
  ON public.org_subscriptions (organization_id);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_status
  ON public.org_subscriptions (status);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_end_date
  ON public.org_subscriptions (end_date);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_effective_modules
  ON public.org_subscriptions USING gin (effective_modules);

CREATE INDEX IF NOT EXISTS idx_sub_ledger_org
  ON public.subscription_ledger (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sub_ledger_status
  ON public.subscription_ledger (status, created_at DESC);

CREATE OR REPLACE FUNCTION public.set_subscription_v2_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_subscription_catalog_updated_at ON public.subscription_catalog;
CREATE TRIGGER set_subscription_catalog_updated_at
  BEFORE UPDATE ON public.subscription_catalog
  FOR EACH ROW EXECUTE FUNCTION public.set_subscription_v2_updated_at();

DROP TRIGGER IF EXISTS set_org_subscriptions_updated_at ON public.org_subscriptions;
CREATE TRIGGER set_org_subscriptions_updated_at
  BEFORE UPDATE ON public.org_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_subscription_v2_updated_at();

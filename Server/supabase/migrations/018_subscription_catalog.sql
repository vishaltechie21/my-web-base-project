-- 018_subscription_catalog.sql
-- Core: table subscription_catalog

BEGIN;

CREATE TABLE IF NOT EXISTS public.subscription_catalog (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  item_type text NOT NULL,
  -- slug for plans, module_key for addons
  key text NOT NULL,
  -- name for plans, display_name for addons
  name text NOT NULL,
  description text,
  price numeric(12,2) NOT NULL DEFAULT 0,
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
  CONSTRAINT subscription_catalog_pkey PRIMARY KEY (id),
  CONSTRAINT subscription_catalog_key_key UNIQUE (key),
  CONSTRAINT subscription_catalog_item_type_check CHECK (item_type IN ('plan', 'addon')),
  CONSTRAINT subscription_catalog_price_nonnegative CHECK (price >= 0),
  CONSTRAINT subscription_catalog_max_users_nonnegative CHECK (max_users >= 0),
  CONSTRAINT subscription_catalog_category_check CHECK (category IS NULL OR category IN ('crm', 'hrms', 'integration'))
);

CREATE INDEX IF NOT EXISTS idx_subscription_catalog_type_active ON public.subscription_catalog (item_type, is_active, display_order);

CREATE OR REPLACE FUNCTION public.set_subscription_v2_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER set_subscription_catalog_updated_at BEFORE UPDATE ON public.subscription_catalog
  FOR EACH ROW EXECUTE FUNCTION public.set_subscription_v2_updated_at();

-- The two module add-ons and their plans
INSERT INTO public.subscription_catalog (item_type, key, name, description, price, icon, category, is_active)
SELECT 'addon', 'hospital', 'Hospital Management',
       'Patients, appointments, admissions, laboratory, pharmacy and hospital billing.',
       0, 'fas fa-house-medical', 'crm', true
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.subscription_catalog (item_type, key, name, description, price, included_modules, max_users, display_order, is_active)
SELECT 'plan', 'hospital-only', 'Hospital Only',
       'Hospital module only: patients, appointments, admissions, laboratory, pharmacy and billing.',
       0, ARRAY['hospital']::text[], 0, 40, true
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.subscription_catalog (item_type, key, name, description, price, icon, category, is_active)
SELECT 'addon', 'factory', 'Factory Management',
       'Material stock, purchase orders, goods receipts, issues and stock counts for a factory.',
       0, 'fas fa-industry', 'crm', true
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.subscription_catalog (item_type, key, name, description, price, included_modules, max_users, display_order, is_active)
SELECT 'plan', 'factory-only', 'Factory Only',
       'Factory module only: materials, buying, stock and stock counts.',
       0, ARRAY['factory']::text[], 0, 50, true
ON CONFLICT (key) DO NOTHING;

COMMIT;

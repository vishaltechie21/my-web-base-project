-- 113_acc_configurations.sql
-- Accounts: table acc_configurations

BEGIN;

CREATE TABLE IF NOT EXISTS public.acc_configurations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  category text NOT NULL,
  config_key text NOT NULL,
  config_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acc_configurations_pkey PRIMARY KEY (id),
  CONSTRAINT acc_config_org_cat_key UNIQUE (organization_id, category, config_key),
  CONSTRAINT acc_configurations_category_check CHECK (category IN (
    'numbering_series', 'posting_rule', 'tax_mapping', 'budget', 'period_lock', 'tally_sync',
    'general'
  )),
  CONSTRAINT acc_configurations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_acc_config_org ON public.acc_configurations (organization_id, category);

ALTER TABLE public.acc_configurations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "acc_configurations_policy" ON public.acc_configurations;
CREATE POLICY "acc_configurations_policy" ON public.acc_configurations FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

COMMIT;

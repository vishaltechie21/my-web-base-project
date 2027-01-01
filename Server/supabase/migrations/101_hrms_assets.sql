-- 101_hrms_assets.sql
-- HRMS: table hrms_assets

BEGIN;

CREATE TABLE IF NOT EXISTS public.hrms_assets (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  asset_tag text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  category_prefix text,
  asset_kind text NOT NULL DEFAULT 'hardware',
  location text,
  brand text,
  model text,
  serial_number text,
  imei text,
  status text NOT NULL DEFAULT 'available',
  condition text NOT NULL DEFAULT 'new',
  assigned_to_user_id uuid,
  assigned_at timestamptz,
  purchase_date date,
  purchase_cost numeric(12,2) NOT NULL DEFAULT 0,
  vendor_name text,
  invoice_no text,
  invoice_url text,
  warranty_expiry_date date,
  useful_life_months integer NOT NULL DEFAULT 36,
  salvage_percent numeric(5,2) NOT NULL DEFAULT 0,
  total_seats integer,
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hrms_assets_pkey PRIMARY KEY (id),
  CONSTRAINT hrms_assets_org_tag_key UNIQUE (organization_id, asset_tag),
  CONSTRAINT hrms_assets_asset_kind_check CHECK (asset_kind IN ('hardware', 'software', 'accessory', 'vehicle', 'furniture', 'access_card', 'other')),
  CONSTRAINT hrms_assets_status_check CHECK (status IN (
    'available', 'pending_acknowledgement', 'assigned', 'in_maintenance', 'reserved', 'lost',
    'retired', 'disposed'
  )),
  CONSTRAINT hrms_assets_condition_check CHECK (condition IN ('new', 'good', 'fair', 'poor', 'damaged')),
  CONSTRAINT hrms_assets_purchase_cost_check CHECK (purchase_cost >= 0),
  CONSTRAINT hrms_assets_useful_life_months_check CHECK (useful_life_months > 0),
  CONSTRAINT hrms_assets_salvage_percent_check CHECK (salvage_percent >= 0 AND salvage_percent <= 100),
  CONSTRAINT hrms_assets_total_seats_check CHECK (total_seats IS NULL OR total_seats > 0),
  CONSTRAINT hrms_assets_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hrms_assets_assigned_to_user_id_fkey FOREIGN KEY (assigned_to_user_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT hrms_assets_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hrms_assets_org_status ON public.hrms_assets (organization_id, status)
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hrms_assets_org_assignee ON public.hrms_assets (organization_id, assigned_to_user_id)
  WHERE assigned_to_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hrms_assets_org_category ON public.hrms_assets (organization_id, category);
CREATE INDEX IF NOT EXISTS idx_hrms_assets_org_warranty ON public.hrms_assets (organization_id, warranty_expiry_date)
  WHERE warranty_expiry_date IS NOT NULL;

ALTER TABLE public.hrms_assets ENABLE ROW LEVEL SECURITY;

COMMIT;

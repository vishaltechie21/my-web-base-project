-- 106: VISHRAY HRMS Asset Management (compact 3-table design)
-- Categories, locations, kits, and AUP policy reuse existing `portal_settings`
-- (`setting_key = 'asset_config'`, JSONB) to minimize table count.
-- Safe to run more than once. Run after 105_vishray_lab_simple_updates.sql.

-- ---------------------------------------------------------------------------
-- 1. hrms_assets: master asset register
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hrms_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  asset_tag text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  category_prefix text NULL,
  asset_kind text NOT NULL DEFAULT 'hardware'
    CHECK (asset_kind IN ('hardware', 'software', 'accessory', 'vehicle', 'furniture', 'access_card', 'other')),
  location text NULL,
  brand text NULL,
  model text NULL,
  serial_number text NULL,
  imei text NULL,
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'pending_acknowledgement', 'assigned', 'in_maintenance', 'reserved', 'lost', 'retired', 'disposed')),
  condition text NOT NULL DEFAULT 'new'
    CHECK (condition IN ('new', 'good', 'fair', 'poor', 'damaged')),
  assigned_to_user_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_at timestamptz NULL,
  purchase_date date NULL,
  purchase_cost numeric(12,2) NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0),
  vendor_name text NULL,
  invoice_no text NULL,
  invoice_url text NULL,
  warranty_expiry_date date NULL,
  useful_life_months integer NOT NULL DEFAULT 36 CHECK (useful_life_months > 0),
  salvage_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (salvage_percent >= 0 AND salvage_percent <= 100),
  total_seats integer NULL CHECK (total_seats IS NULL OR total_seats > 0),
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hrms_assets_org_tag_key UNIQUE (organization_id, asset_tag)
);

CREATE INDEX IF NOT EXISTS idx_hrms_assets_org_status
  ON public.hrms_assets (organization_id, status) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_hrms_assets_org_assignee
  ON public.hrms_assets (organization_id, assigned_to_user_id) WHERE assigned_to_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hrms_assets_org_category
  ON public.hrms_assets (organization_id, category);
CREATE INDEX IF NOT EXISTS idx_hrms_assets_org_warranty
  ON public.hrms_assets (organization_id, warranty_expiry_date) WHERE warranty_expiry_date IS NOT NULL;

ALTER TABLE public.hrms_assets ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 2. hrms_asset_assignments: full custody, acknowledgement & recovery ledger
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hrms_asset_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES public.hrms_assets(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  expected_return_date date NULL,
  issued_condition text NOT NULL DEFAULT 'good'
    CHECK (issued_condition IN ('new', 'good', 'fair', 'poor', 'damaged')),
  accessories_issued jsonb NOT NULL DEFAULT '[]'::jsonb,
  ack_required boolean NOT NULL DEFAULT true,
  ack_status text NOT NULL DEFAULT 'pending'
    CHECK (ack_status IN ('pending', 'acknowledged', 'disputed')),
  ack_at timestamptz NULL,
  ack_note text NULL,
  returned_at timestamptz NULL,
  received_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  return_condition text NULL
    CHECK (return_condition IS NULL OR return_condition IN ('new', 'good', 'fair', 'poor', 'damaged')),
  accessories_returned jsonb NOT NULL DEFAULT '[]'::jsonb,
  return_notes text NULL,
  damage_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (damage_amount >= 0),
  recovery_status text NOT NULL DEFAULT 'none'
    CHECK (recovery_status IN ('none', 'pending', 'approved', 'recovered_payroll', 'waived')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'returned', 'lost', 'transferred')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hrms_asset_assignments_org_emp
  ON public.hrms_asset_assignments (organization_id, employee_id, status);
CREATE INDEX IF NOT EXISTS idx_hrms_asset_assignments_asset
  ON public.hrms_asset_assignments (asset_id, assigned_at DESC);

ALTER TABLE public.hrms_asset_assignments ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 3. hrms_asset_activities: unified requests, maintenance, audits & history
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hrms_asset_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  record_type text NOT NULL CHECK (record_type IN ('request', 'maintenance', 'audit', 'history')),
  asset_id uuid NULL REFERENCES public.hrms_assets(id) ON DELETE SET NULL,
  employee_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  priority text NULL CHECK (priority IS NULL OR priority IN ('low', 'medium', 'high', 'urgent')),
  amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  occurred_on timestamptz NOT NULL DEFAULT now(),
  due_on date NULL,
  notes text NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  handled_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  handled_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hrms_asset_activities_org_type
  ON public.hrms_asset_activities (organization_id, record_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hrms_asset_activities_asset
  ON public.hrms_asset_activities (asset_id, created_at DESC) WHERE asset_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hrms_asset_activities_emp
  ON public.hrms_asset_activities (organization_id, employee_id, record_type) WHERE employee_id IS NOT NULL;

ALTER TABLE public.hrms_asset_activities ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';

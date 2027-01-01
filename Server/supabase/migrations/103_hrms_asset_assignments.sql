-- 103_hrms_asset_assignments.sql
-- HRMS: table hrms_asset_assignments

BEGIN;

CREATE TABLE IF NOT EXISTS public.hrms_asset_assignments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  assigned_by uuid,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  expected_return_date date,
  issued_condition text NOT NULL DEFAULT 'good',
  accessories_issued jsonb NOT NULL DEFAULT '[]'::jsonb,
  ack_required boolean NOT NULL DEFAULT true,
  ack_status text NOT NULL DEFAULT 'pending',
  ack_at timestamptz,
  ack_note text,
  returned_at timestamptz,
  received_by uuid,
  return_condition text,
  accessories_returned jsonb NOT NULL DEFAULT '[]'::jsonb,
  return_notes text,
  damage_amount numeric(12,2) NOT NULL DEFAULT 0,
  recovery_status text NOT NULL DEFAULT 'none',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hrms_asset_assignments_pkey PRIMARY KEY (id),
  CONSTRAINT hrms_asset_assignments_issued_condition_check CHECK (issued_condition IN ('new', 'good', 'fair', 'poor', 'damaged')),
  CONSTRAINT hrms_asset_assignments_ack_status_check CHECK (ack_status IN ('pending', 'acknowledged', 'disputed')),
  CONSTRAINT hrms_asset_assignments_return_condition_check CHECK (return_condition IS NULL OR return_condition IN ('new', 'good', 'fair', 'poor', 'damaged')),
  CONSTRAINT hrms_asset_assignments_damage_amount_check CHECK (damage_amount >= 0),
  CONSTRAINT hrms_asset_assignments_recovery_status_check CHECK (recovery_status IN ('none', 'pending', 'approved', 'recovered_payroll', 'waived')),
  CONSTRAINT hrms_asset_assignments_status_check CHECK (status IN ('active', 'returned', 'lost', 'transferred')),
  CONSTRAINT hrms_asset_assignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hrms_asset_assignments_asset_id_fkey FOREIGN KEY (asset_id) REFERENCES public.hrms_assets(id) ON DELETE CASCADE,
  CONSTRAINT hrms_asset_assignments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hrms_asset_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT hrms_asset_assignments_received_by_fkey FOREIGN KEY (received_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hrms_asset_assignments_org_emp ON public.hrms_asset_assignments (organization_id, employee_id, status);
CREATE INDEX IF NOT EXISTS idx_hrms_asset_assignments_asset ON public.hrms_asset_assignments (asset_id, assigned_at DESC);

ALTER TABLE public.hrms_asset_assignments ENABLE ROW LEVEL SECURITY;

COMMIT;

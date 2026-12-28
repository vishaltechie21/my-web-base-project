-- 105: VISHRAY standalone lab simple updates:
--   1. Sample collected / rejected status and reason on hms_lab_orders.
--   2. Critical value (LL/HH) notification log (who was informed, how, when).
--   3. Lightweight result & sample edit history (who changed, when, why).
-- Safe to run more than once. Run after 104_hospital_lab_reports.sql.

-- ---------------------------------------------------------------------------
-- 1. Sample status & rejection fields on existing orders table
-- ---------------------------------------------------------------------------
ALTER TABLE public.hms_lab_orders
  ADD COLUMN IF NOT EXISTS sample_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS sample_rejected_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS sample_rejected_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sample_rejection_reason text NULL;

ALTER TABLE public.hms_lab_orders
  DROP CONSTRAINT IF EXISTS hms_lab_orders_sample_status_check;
ALTER TABLE public.hms_lab_orders
  ADD CONSTRAINT hms_lab_orders_sample_status_check
  CHECK (sample_status IN ('pending', 'collected', 'rejected'));

-- Backfill orders whose sample was already collected before this migration.
UPDATE public.hms_lab_orders
SET sample_status = 'collected'
WHERE sample_collected_at IS NOT NULL
  AND sample_status = 'pending';

-- ---------------------------------------------------------------------------
-- 2. Critical value (LL / HH) notification logs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_lab_critical_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lab_order_id uuid NOT NULL REFERENCES public.hms_lab_orders(id) ON DELETE CASCADE,
  lab_order_item_id uuid NULL REFERENCES public.hms_lab_order_items(id) ON DELETE SET NULL,
  parameter_name text NOT NULL,
  value text NOT NULL,
  flag text NOT NULL CHECK (flag IN ('LL', 'HH')),
  informed_to text NOT NULL,
  method text NOT NULL CHECK (method IN ('phone', 'in_person', 'whatsapp', 'sms', 'other')),
  informed_at timestamptz NOT NULL DEFAULT now(),
  notes text NULL,
  recorded_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_critical_logs_order
  ON public.hms_lab_critical_logs (lab_order_id, informed_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_lab_critical_logs_org
  ON public.hms_lab_critical_logs (organization_id, created_at DESC);

ALTER TABLE public.hms_lab_critical_logs ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 3. Result & sample edit history (append-only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hms_lab_result_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lab_order_id uuid NOT NULL REFERENCES public.hms_lab_orders(id) ON DELETE CASCADE,
  lab_order_item_id uuid NULL REFERENCES public.hms_lab_order_items(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('sample_collected', 'sample_rejected', 'results_saved', 'approved', 'reopened', 'cancelled')),
  reason text NULL,
  changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  changed_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_result_history_order
  ON public.hms_lab_result_history (lab_order_id, changed_at DESC);

ALTER TABLE public.hms_lab_result_history ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';

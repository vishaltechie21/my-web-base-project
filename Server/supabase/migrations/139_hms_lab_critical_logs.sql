-- 139_hms_lab_critical_logs.sql
-- Hospital: table hms_lab_critical_logs

BEGIN;

CREATE TABLE IF NOT EXISTS public.hms_lab_critical_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  lab_order_id uuid NOT NULL,
  lab_order_item_id uuid,
  parameter_name text NOT NULL,
  value text NOT NULL,
  flag text NOT NULL,
  informed_to text NOT NULL,
  method text NOT NULL,
  informed_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hms_lab_critical_logs_pkey PRIMARY KEY (id),
  CONSTRAINT hms_lab_critical_logs_flag_check CHECK (flag IN ('LL', 'HH')),
  CONSTRAINT hms_lab_critical_logs_method_check CHECK (method IN ('phone', 'in_person', 'whatsapp', 'sms', 'other')),
  CONSTRAINT hms_lab_critical_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_critical_logs_lab_order_id_fkey FOREIGN KEY (lab_order_id) REFERENCES public.hms_lab_orders(id) ON DELETE CASCADE,
  CONSTRAINT hms_lab_critical_logs_lab_order_item_id_fkey FOREIGN KEY (lab_order_item_id) REFERENCES public.hms_lab_order_items(id) ON DELETE SET NULL,
  CONSTRAINT hms_lab_critical_logs_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hms_lab_critical_logs_order ON public.hms_lab_critical_logs (lab_order_id, informed_at DESC);
CREATE INDEX IF NOT EXISTS idx_hms_lab_critical_logs_org ON public.hms_lab_critical_logs (organization_id, created_at DESC);

ALTER TABLE public.hms_lab_critical_logs ENABLE ROW LEVEL SECURITY;

COMMIT;
